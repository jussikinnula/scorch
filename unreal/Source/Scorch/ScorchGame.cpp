#include "ScorchGame.h"

#include "Components/DirectionalLightComponent.h"
#include "Components/DynamicMeshComponent.h"
#include "Components/ExponentialHeightFogComponent.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/PointLightComponent.h"
#include "Components/SkyLightComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Dom/JsonObject.h"
#include "DynamicRHI.h"
#include "Engine/Canvas.h"
#include "Engine/Engine.h"
#include "Engine/Font.h"
#include "Engine/StaticMesh.h"
#include "Engine/TextureCube.h"
#include "EngineUtils.h"
#include "GameFramework/PlayerController.h"
#include "IWebSocket.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Misc/CommandLine.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Modules/ModuleManager.h"
#include "NiagaraFunctionLibrary.h"
#include "NiagaraComponent.h"
#include "NiagaraSystem.h"
#include "RenderTimer.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "UObject/ConstructorHelpers.h"
#include "UnrealClient.h"
#include "WebSocketsModule.h"

IMPLEMENT_PRIMARY_GAME_MODULE(FDefaultGameModuleImpl, Scorch, "Scorch");
DEFINE_LOG_CATEGORY_STATIC(LogScorch, Log, All);

namespace
{
	constexpr int32 ProtocolVersion = 54;
	/** The eye, in pixels of the field: over the middle, 40 below the top and 1500 in front of the plane of play. */
	constexpr float EyeX = 640, EyeY = 40, EyeAway = 1500;
	constexpr float ShotsInterval = 0.05f, Gravity = 900;

	/** The shapes are drawn smaller than they are, and a shield is hit as far as this from the tank (shared/sim/field.ts). */
	constexpr float ShapeSize = 0.75f, ShieldRadius = 30;
	/** How far in front of the plane of play a shield is: just before the tank, so that the land hides what is under it. */
	constexpr float ShieldAhead = 11;

	/** Where a pane in front of the plane of play has to be, to be seen at a place of that plane: before all the land, or so far. */
	FVector Before(double X, double Y, double Ahead = 70)
	{
		const double Near = (EyeAway - Ahead) / EyeAway;
		return AScorchField::Place(EyeX + (X - EyeX) * Near, EyeY + (Y - EyeY) * Near, -Ahead);
	}

	/** The way of an arrow on the screen, clockwise from the right, as y goes down. */
	float AngleOf(FVector2D Way) { return FMath::Atan2(Way.Y, Way.X); }

	UMaterialInstanceDynamic* PaintOf(UStaticMeshComponent* Of) { return CastChecked<UMaterialInstanceDynamic>(Of->GetMaterial(0)); }

	FLinearColor Hex(const TCHAR* Text) { return FLinearColor(FColor::FromHex(Text)); }

	TArray<float> Numbers(const TCHAR* Name)
	{
		FString Text;
		FParse::Value(FCommandLine::Get(), Name, Text, false);
		TArray<FString> Parts;
		Text.ParseIntoArray(Parts, TEXT(","));
		TArray<float> Found;
		for (const FString& Each : Parts) { Found.Add(FCString::Atof(*Each)); }
		return Found;
	}
}

AScorchGame::AScorchGame()
{
	DefaultPawnClass = nullptr;
	HUDClass = AScorchHud::StaticClass();
}

void AScorchGame::BeginPlay()
{
	Super::BeginPlay();
	AScorchField* Field = GetWorld()->SpawnActor<AScorchField>();
	if (APlayerController* Player = GetWorld()->GetFirstPlayerController())
	{
		Player->SetViewTarget(Field);
	}
}

FLinearColor AScorchField::ColorOf(int32 Id)
{
	static const TCHAR* Colors[] = { TEXT("e6194b"), TEXT("3cb44b"), TEXT("ffe119"), TEXT("4363d8"), TEXT("f58231"),
		TEXT("b45cf0"), TEXT("42d4f4"), TEXT("f032e6"), TEXT("bfef45"), TEXT("fabed4") };
	return Hex(Colors[Id % 10]);
}

AScorchField::AScorchField()
{
	PrimaryActorTick.bCanEverTick = true;
	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
	// What is loaded by its name has to be known when the game is packed
	for (const TCHAR* Each : { TEXT("/Engine/BasicShapes/Cube.Cube"), TEXT("/Engine/BasicShapes/Sphere.Sphere"), TEXT("/Engine/BasicShapes/Cylinder.Cylinder"),
		TEXT("/Engine/BasicShapes/Cone.Cone"), TEXT("/Engine/BasicShapes/Plane.Plane"), TEXT("/Engine/EngineResources/GrayLightTextureCube.GrayLightTextureCube"),
		TEXT("/Game/Dirt.Dirt"), TEXT("/Game/Sky.Sky"), TEXT("/Game/Fire.Fire"), TEXT("/Game/Shield.Shield"), TEXT("/Game/Paint.Paint"), TEXT("/Game/Glow.Glow"),
		TEXT("/Game/Stone.Stone"), TEXT("/Game/Shot.Shot"), TEXT("/Game/Engine.Engine"), TEXT("/Game/Beam.Beam"), TEXT("/Game/Flames.Flames"), TEXT("/NiagaraFluids/Templates/Gas/3D/Systems/Grid3D_Gas_Explosion.Grid3D_Gas_Explosion") })
	{
		Kept.Add(ConstructorHelpers::FObjectFinder<UObject>(Each).Object);
	}
}

template <typename T> static T* Add(AActor* To, USceneComponent* Under)
{
	T* Made = NewObject<T>(To);
	Made->SetMobility(EComponentMobility::Movable);
	Made->SetupAttachment(Under);
	Made->RegisterComponent();
	return Made;
}

UMaterialInstanceDynamic* AScorchField::Painted(const TCHAR* Name, FLinearColor Color, float Metal, float Rough)
{
	UMaterialInstanceDynamic* Made = UMaterialInstanceDynamic::Create(LoadObject<UMaterialInterface>(nullptr, Name), this);
	Made->SetVectorParameterValue("Color", Color);
	Made->SetScalarParameterValue("Metal", Metal);
	Made->SetScalarParameterValue("Rough", Rough);
	return Made;
}

/** A simple shape of the engine, which is 100 in each direction. The place and the size are in pixels. */
UStaticMeshComponent* AScorchField::Part(USceneComponent* To, UStaticMesh* Mesh, UMaterialInterface* Paint, FVector At, FVector Size, FRotator Turn)
{
	UStaticMeshComponent* Made = Add<UStaticMeshComponent>(this, To);
	Made->SetStaticMesh(Mesh);
	Made->SetMaterial(0, Paint);
	Made->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	Made->SetRelativeTransform(FTransform(Turn, At * 10, Size / 10));
	return Made;
}

void AScorchField::BeginPlay()
{
	Super::BeginPlay();
	const TCHAR* Line = FCommandLine::Get();
	Server = TEXT("ws://localhost:4198");
	FParse::Value(Line, TEXT("Server="), Server);
	FParse::Value(Line, TEXT("Wait="), Wait);
	FParse::Value(Line, TEXT("Pictures="), Pictures);
	FParse::Value(Line, TEXT("Glare="), Glare);
	FParse::Value(Line, TEXT("GasSize="), GasSize);
	FParse::Bool(Line, TEXT("Ball="), bBall);
	// Settings of the engine to compare with, "r.Name 0;r.Other 1", and when to tell what the graphics chip spends its time on
	FString Settings;
	FParse::Value(Line, TEXT("Set="), Settings);
	TArray<FString> Asked;
	Settings.ParseIntoArray(Asked, TEXT(";"));
	for (const FString& One : Asked) { GEngine->Exec(GetWorld(), *One); }
	FParse::Value(Line, TEXT("Profile="), Profile);
	Times = Numbers(TEXT("After="));
	Parts = Numbers(TEXT("Parts="));

	Cube = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cube.Cube"));
	Ball = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Sphere.Sphere"));
	Tube = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cylinder.Cylinder"));
	Cone = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cone.Cone"));
	Pane = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Plane.Plane"));
	// -Gas=none leaves the simulated smoke out, and -Ball=0 the ball of fire
	FString GasName = TEXT("Grid3D_Gas_Explosion");
	FParse::Value(Line, TEXT("Gas="), GasName);
	if (GasName != TEXT("none"))
	{
		Gas = LoadObject<UNiagaraSystem>(nullptr, *FString::Printf(TEXT("/NiagaraFluids/Templates/Gas/3D/Systems/%s.%s"), *GasName, *GasName));
	}

	Dirt = UMaterialInstanceDynamic::Create(LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Dirt.Dirt")), this);
	Marks.Init(FVector4f(0, 0, 0, 0), 3);
	for (int32 i = 0; i < FLand::Pieces; i++)
	{
		UDynamicMeshComponent* Piece = Add<UDynamicMeshComponent>(this, RootComponent);
		Piece->SetMaterial(0, Dirt);
		Piece->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		Piece->SetDeferredCollisionUpdatesEnabled(true, false);
		Ground.Add(Piece);
	}

	Hills = Add<UDynamicMeshComponent>(this, RootComponent);
	Hills->SetMaterial(0, Dirt);
	Hills->SetCollisionEnabled(ECollisionEnabled::NoCollision);

	// The sky of a sunset, 3000 pixels behind the field, and larger than what is seen of it there
	Sky = UMaterialInstanceDynamic::Create(LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Sky.Sky")), this);
	Sky->SetVectorParameterValue("Top", Hex(TEXT("1c1f52")));
	Sky->SetVectorParameterValue("Middle", Hex(TEXT("7a3f78")));
	Sky->SetVectorParameterValue("Low", Hex(TEXT("f0793a")));
	Sky->SetVectorParameterValue("SunColor", Hex(TEXT("ff9a4a")));
	UStaticMeshComponent* Back = Part(RootComponent, Pane, Sky, FVector(3000, 0, -240), FVector(3600, 5400, 1), FRotator(90, 0, 0));
	Back->SetCastShadow(false);

	const FLinearColor SunColor = Hex(TEXT("ff9a4a"));
	UDirectionalLightComponent* Low = Add<UDirectionalLightComponent>(this, RootComponent);
	// Towards the light: away from the eye, a little to the left, and high
	Low->SetWorldRotation((-FVector(0.62, -0.45, 0.62)).Rotation());
	Low->SetLightColor(SunColor);
	Low->SetIntensity(9);
	Low->SetLightSourceAngle(1.5f);
	Low->SetVolumetricScatteringIntensity(1.2f);
	UDirectionalLightComponent* Fill = Add<UDirectionalLightComponent>(this, RootComponent);
	Fill->SetWorldRotation((-FVector(-1.0, 0.36, 0.7)).Rotation());
	Fill->SetLightColor(Hex(TEXT("d8a0a8")));
	Fill->SetIntensity(1.5f);
	Fill->SetCastShadows(false);
	Fill->SetVolumetricScatteringIntensity(0);
	Fill->SetForwardShadingPriority(-1);
	Fill->SetSpecularScale(0.2f);

	USkyLightComponent* Around = Add<USkyLightComponent>(this, RootComponent);
	Around->SourceType = SLS_SpecifiedCubemap;
	Around->SetCubemap(LoadObject<UTextureCube>(nullptr, TEXT("/Engine/EngineResources/GrayLightTextureCube.GrayLightTextureCube")));
	Around->SetLightColor(Hex(TEXT("8a78a8")));
	Around->SetIntensity(1.6f);
	Around->SetLowerHemisphereColor(FLinearColor(0.10f, 0.04f, 0.03f));

	UExponentialHeightFogComponent* Haze = Add<UExponentialHeightFogComponent>(this, RootComponent);
	Haze->SetFogDensity(0.02f);
	Haze->SetStartDistance(16500);
	Haze->SetFogHeightFalloff(0.002f);
	Haze->SetFogInscatteringColor(FLinearColor(0.24f, 0.055f, 0.03f));
	Haze->SetFogCutoffDistance(40000);
	Haze->SetVolumetricFog(true);
	Haze->SetVolumetricFogDistance(24000);
	Haze->SetVolumetricFogScatteringDistribution(0.5f);
	Haze->SetVolumetricFogExtinctionScale(0.4f);

	for (TObjectPtr<UInstancedStaticMeshComponent>* Each : { &Sparks, &Stones })
	{
		*Each = Add<UInstancedStaticMeshComponent>(this, RootComponent);
		(*Each)->SetStaticMesh(Cube);
		(*Each)->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	}
	Sparks->SetMaterial(0, Painted(TEXT("/Game/Glow.Glow"), FLinearColor(60, 16, 2.5f)));
	Sparks->SetCastShadow(false);
	Stones->SetMaterial(0, LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Stone.Stone")));

	ReadShapes();
}

/** What the web game tells of its weapons: copied into the content by tools/make_assets.py. */
void AScorchField::ReadShapes()
{
	auto Read = [](const TCHAR* Name)
	{
		FString Text;
		TSharedPtr<FJsonObject> Made;
		if (!FFileHelper::LoadFileToString(Text, *(FPaths::ProjectContentDir() / TEXT("Told") / Name))
			|| !FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text), Made) || !Made)
		{
			UE_LOG(LogScorch, Error, TEXT("Cannot read %s: run tools/make_assets.py"), Name);
			Made = MakeShared<FJsonObject>();
		}
		return Made.ToSharedRef();
	};
	const TSharedRef<FJsonObject> Weapons = Read(TEXT("weapons.json")), Told = Read(TEXT("shapes.json"));
	for (const auto& Each : Weapons->Values) { Kinds.Add(FString(Each.Key), Each.Value->AsObject()->GetStringField(TEXT("kind"))); }
	for (const auto& Each : Told->Values)
	{
		const TSharedPtr<FJsonObject>* One = nullptr;
		if (!Each.Value->TryGetObject(One)) { continue; }
		FShape& Shape = Shapes.Add(FString(Each.Key));
		for (const TSharedPtr<FJsonValue>& Place : (*One)->GetArrayField(TEXT("places")))
		{
			const TArray<TSharedPtr<FJsonValue>>& Four = Place->AsArray();
			Shape.Places.Add(FLinearColor(Four[0]->AsNumber(), Four[1]->AsNumber(), Four[2]->AsNumber(), Four[3]->AsNumber()));
		}
		const TArray<TSharedPtr<FJsonValue>>& Point = (*One)->GetArrayField(TEXT("point"));
		Shape.Point = FVector2D(Point[0]->AsNumber(), Point[1]->AsNumber());
		Shape.Half = (*One)->GetNumberField(TEXT("half"));
		Shape.bTumbles = (*One)->GetBoolField(TEXT("tumbles"));
		const TSharedPtr<FJsonObject>* More = nullptr;
		if ((*One)->TryGetObjectField(TEXT("flame"), More))
		{
			Shape.Flame = FLinearColor((*More)->GetNumberField(TEXT("x")), (*More)->GetNumberField(TEXT("width")), (*More)->GetNumberField(TEXT("length")), 0) * ShapeSize;
		}
		if ((*One)->TryGetObjectField(TEXT("light"), More))
		{
			const TArray<TSharedPtr<FJsonValue>>& Color = (*More)->GetArrayField(TEXT("color"));
			Shape.Color = FLinearColor(FColor(Color[0]->AsNumber(), Color[1]->AsNumber(), Color[2]->AsNumber()));
			Shape.Halo = FLinearColor((*More)->GetNumberField(TEXT("x")) * ShapeSize, (*More)->GetNumberField(TEXT("reach")) * ShapeSize * 1.3f, (*More)->GetNumberField(TEXT("strength")), 0);
		}
	}
}

void AScorchField::CalcCamera(float Delta, FMinimalViewInfo& View)
{
	const FVector2D Shaken = FVector2D(FMath::FRandRange(-1.f, 1.f), FMath::FRandRange(-1.f, 1.f)) * FMath::Min(Shake, 18.f);
	View.Location = Place(EyeX + Shaken.X, EyeY + Shaken.Y, -EyeAway);
	View.Rotation = FRotator::ZeroRotator;
	View.FOV = FMath::RadiansToDegrees(2 * FMath::Atan(640 / EyeAway));
	View.AspectRatio = 1280.f / 720;
	View.bConstrainAspectRatio = true;
	// It looks straight ahead, and the picture is cut from below the middle, so the plane of play fills it exactly
	View.OffCenterProjectionOffset = FVector2D(0, -(360 - EyeY) / 360);
	View.PostProcessBlendWeight = 1;
	FPostProcessSettings& Look = View.PostProcessSettings;
	Look.bOverride_AutoExposureMethod = Look.bOverride_AutoExposureBias = Look.bOverride_AutoExposureApplyPhysicalCameraExposure = true;
	Look.AutoExposureMethod = AEM_Manual;
	Look.AutoExposureApplyPhysicalCameraExposure = false;
	Look.AutoExposureBias = 0;
	FParse::Value(FCommandLine::Get(), TEXT("Exposure="), Look.AutoExposureBias);
	Look.bOverride_BloomIntensity = Look.bOverride_VignetteIntensity = true;
	Look.BloomIntensity = 0.6f;
	Look.VignetteIntensity = 0.35f;
	Look.bOverride_LumenFinalGatherQuality = Look.bOverride_LumenSceneLightingUpdateSpeed = Look.bOverride_LumenFinalGatherLightingUpdateSpeed = true;
	Look.LumenFinalGatherQuality = 1;
	// A fire comes and goes in seconds
	Look.LumenSceneLightingUpdateSpeed = 4;
	Look.LumenFinalGatherLightingUpdateSpeed = 4;
}

void AScorchField::Connect()
{
	Socket = FModuleManager::LoadModuleChecked<FWebSocketsModule>("WebSockets").CreateWebSocket(
		FString::Printf(TEXT("%s/ws?protocol=%d"), *Server, ProtocolVersion));
	Socket->OnMessage().AddUObject(this, &AScorchField::Receive);
	Socket->OnConnectionError().AddWeakLambda(this, [this](const FString& Error) { Status = TEXT("No server at ") + Server + TEXT(": ") + Error; UE_LOG(LogScorch, Error, TEXT("%s"), *Status); });
	Socket->Connect();
}

void AScorchField::Receive(const FString& Text)
{
	TSharedPtr<FJsonObject> Message;
	if (!FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text), Message) || !Message) { return; }
	const FString Type = Message->GetStringField(TEXT("type"));
	if (Type == TEXT("hello"))
	{
		FString Code = TEXT("aaaaaa");
		FParse::Value(FCommandLine::Get(), TEXT("Watch="), Code);
		Socket->Send(FString::Printf(TEXT("{\"type\":\"watch\",\"token\":\"%s\"}"), *Code));
	}
	else if (Type == TEXT("room"))
	{
		const TSharedPtr<FJsonObject> State = Message->GetObjectField(TEXT("state"));
		for (const TSharedPtr<FJsonValue>& Each : State->GetArrayField(TEXT("players")))
		{
			Names.Add(Each->AsObject()->GetIntegerField(TEXT("id")), Each->AsObject()->GetStringField(TEXT("name")));
		}
		Wind = State->GetNumberField(TEXT("wind"));
		Status = FString::Printf(TEXT("Round %d · wind %d %s"), State->GetIntegerField(TEXT("round")), FMath::Abs(FMath::RoundToInt(Wind)), Wind < 0 ? TEXT("<") : TEXT(">"));
	}
	else if (Type == TEXT("field"))
	{
		StartField(*Message->GetObjectField(TEXT("field")));
	}
	else if (Type == TEXT("terrain"))
	{
		for (const TSharedPtr<FJsonValue>& Each : Message->GetArrayField(TEXT("changes")))
		{
			const TSharedPtr<FJsonObject> Change = Each->AsObject();
			const FString Op = Change->GetStringField(TEXT("op"));
			if (Op == TEXT("carve"))
			{
				Land.Carve(Change->GetIntegerField(TEXT("x")), Change->GetIntegerField(TEXT("y")), Change->GetIntegerField(TEXT("r")));
			}
			else if (Op == TEXT("settle"))
			{
				Land.Settle();
				Falling = 0;
			}
			else
			{
				UE_LOG(LogScorch, Warning, TEXT("Not shown in this trial: %s"), *Op);
			}
		}
		TellTanks(Message->GetArrayField(TEXT("tanks")));
	}
	else if (Type == TEXT("aim"))
	{
		if (FTank* Tank = Tanks.Find(Message->GetIntegerField(TEXT("id")))) { Tank->Angle = Message->GetNumberField(TEXT("angle")); }
	}
	else if (Type == TEXT("shots"))
	{
		TellShots(Message->GetArrayField(TEXT("shots")));
	}
	else if (Type == TEXT("beam"))
	{
		const FString Weapon = Message->GetStringField(TEXT("weapon"));
		FBeam& Beam = Beams.AddDefaulted_GetRef();
		Beam.From = FVector2D(Message->GetNumberField(TEXT("x1")), Message->GetNumberField(TEXT("y1")));
		Beam.To = FVector2D(Message->GetNumberField(TEXT("x2")), Message->GetNumberField(TEXT("y2")));
		Beam.Kind = Weapon == TEXT("lightning") ? 1 : Weapon == TEXT("death-beam") ? 2 : 0;
		Beam.Life = Beam.Kind == 2 ? 2 : 0.45f;
		Beam.Key = FMath::FRandRange(0.f, 90.f);
		// Large enough to be turned any way
		const float Wide = FVector2D::Distance(Beam.From, Beam.To) + 160;
		const FVector2D Middle = (Beam.From + Beam.To) / 2;
		UMaterialInstanceDynamic* Paint = UMaterialInstanceDynamic::Create(LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Beam.Beam")), this);
		Paint->SetVectorParameterValue("Line", FLinearColor(Beam.From.X, Beam.From.Y, Beam.To.X, Beam.To.Y));
		Beam.Body = Part(RootComponent, Pane, Paint, Before(Middle.X, Middle.Y) / 10, FVector(Wide, Wide, 1), FRotator(90, 0, 0));
		Beam.Body->SetCastShadow(false);
		Beam.Body->SetTranslucentSortPriority(6);
		for (int32 i = 0; i < 3; i++)
		{
			const FVector2D At = FMath::Lerp(Beam.From, Beam.To, Beam.Kind == 2 ? 0.35f + 0.3f * i : 0.1f + 0.42f * i);
			UPointLightComponent* Light = Beam.Lights.Add_GetRef(Add<UPointLightComponent>(this, RootComponent));
			Light->SetWorldLocation(Place(At.X, At.Y, -85));
			Light->SetIntensityUnits(ELightUnits::Unitless);
			Light->SetLightColor(Beam.Kind == 0 ? FLinearColor(1, 0.06f, 0.05f) : Beam.Kind == 1 ? FLinearColor(0.5f, 0.6f, 1) : FLinearColor(0.06f, 0.22f, 1));
			Light->SetAttenuationRadius(Beam.Kind == 1 ? 6500 : 3600);
			Light->SetCastShadows(false);
		}
		if (Beam.Kind == 1) { Shake = FMath::Max(Shake, 5.f); }
	}
	else if (Type == TEXT("explode"))
	{
		const FVector2D At(Message->GetNumberField(TEXT("x")), Message->GetNumberField(TEXT("y")));
		const float Radius = Message->GetNumberField(TEXT("radius"));
		for (auto& Each : Tanks)
		{
			// The Mag Deflector has no bubble to show it on
			FTank& Tank = Each.Value;
			if (Tank.Shield > 0 && Tank.Energy > 0 && Tank.Kind < 2 && FVector2D::Distance(At, Tank.At) <= ShieldRadius + Radius) { Strike(Tank, At, At.X * 7 + At.Y * 13); }
		}
		int32 Bomb = -1;
		Message->TryGetNumberField(TEXT("part"), Bomb);
		Explode(At, Radius, Message->GetStringField(TEXT("weapon")), Bomb);
	}
	else if (Type == TEXT("burn"))
	{
		Burn(Message->GetIntegerField(TEXT("id")), Message->GetIntegerField(TEXT("x")), Message->GetArrayField(TEXT("depths")));
	}
}

void AScorchField::StartField(const FJsonObject& Field)
{
	FTerrain Front;
	Front.Height = Field.GetIntegerField(TEXT("height"));
	for (const TSharedPtr<FJsonValue>& Column : Field.GetArrayField(TEXT("terrain")))
	{
		TArray<int32>& Runs = Front.Columns.AddDefaulted_GetRef();
		for (const TSharedPtr<FJsonValue>& Each : Column->AsArray()) { Runs.Add(int32(Each->AsNumber())); }
	}
	const TSharedPtr<FJsonObject> Scenery = Field.GetObjectField(TEXT("scenery"));
	const double Seed = Scenery->GetNumberField(TEXT("seed"));
	static const TMap<FString, TPair<const TCHAR*, const TCHAR*>> Grounds = {
		{ TEXT("earth"), { TEXT("a8744c"), TEXT("6a4430") } }, { TEXT("sand"), { TEXT("e6b47c"), TEXT("8a5434") } },
		{ TEXT("grass"), { TEXT("d8c8a0"), TEXT("80684c") } }, { TEXT("snow"), { TEXT("eef2f8"), TEXT("8296b4") } },
		{ TEXT("rock"), { TEXT("9a9690"), TEXT("46444a") } }, { TEXT("ice"), { TEXT("cfe6f4"), TEXT("5f86ac") } } };
	const auto* Colors = Grounds.Find(Scenery->GetStringField(TEXT("ground")));
	Dirt->SetVectorParameterValue("Light", Hex(Colors ? Colors->Key : TEXT("a8744c")));
	Dirt->SetVectorParameterValue("Dark", Hex(Colors ? Colors->Value : TEXT("6a4430")));
	Dust = Hex(Colors ? Colors->Key : TEXT("a8744c"));
	Sun = FVector2D(1280 * (0.2 + 0.6 * FMath::Frac(Seed * 0.618034)), 720 * 0.70);
	Sky->SetVectorParameterValue("Sun", FLinearColor(Sun.X, Sun.Y, 0, 0));
	Marks.Init(FVector4f(0, 0, 0, 0), 3);
	Land.Start(Front, int32(int64(Seed) & 0xfffff));
	Hills->SetMesh(Land.Beyond());
	for (auto& Each : Shots) { Drop(Each.Value); }
	for (FShot& Each : Cases) { Drop(Each); }
	Shots.Reset();
	Cases.Reset();
	Falling = -1;
	TellTanks(Field.GetArrayField(TEXT("tanks")));
	for (auto& Each : Tanks) { Each.Value.Shown = Each.Value.At; }
	if (Began < 0) { Began = FPlatformTime::Seconds(); }
}

void AScorchField::TellTanks(const TArray<TSharedPtr<FJsonValue>>& Told)
{
	for (const TSharedPtr<FJsonValue>& Each : Told)
	{
		const TSharedPtr<FJsonObject> One = Each->AsObject();
		const int32 Id = One->GetIntegerField(TEXT("id"));
		const bool bNew = !Tanks.Contains(Id);
		FTank& Tank = Tanks.FindOrAdd(Id);
		Tank.At = FVector2D(One->GetNumberField(TEXT("x")), One->GetNumberField(TEXT("y")));
		Tank.Angle = One->GetNumberField(TEXT("angle"));
		Tank.Energy = One->GetNumberField(TEXT("energy"));
		const float Shield = One->GetNumberField(TEXT("shield"));
		if (Shield > 0)
		{
			if (Tank.Shield <= 0) { Tank.Up = 0; }
			Tank.ShieldMax = One->GetNumberField(TEXT("shieldMax"));
			Tank.Left = FMath::Clamp(Shield / FMath::Max(1.f, Tank.ShieldMax), 0.f, 1.f);
			Tank.bDeflects = One->HasField(TEXT("deflects"));
			const bool bProof = One->HasField(TEXT("laserproof"));
			Tank.Kind = bProof ? 1 : One->HasField(TEXT("repels")) ? 2 : 0;
			// The colours and the thick line are those of the web game (shieldLook)
			Tank.bThick = bProof || (Tank.Kind == 0 && !Tank.bDeflects && Tank.ShieldMax >= 200);
			Tank.Color = Hex(bProof ? TEXT("ffd786") : Tank.Kind == 2 ? TEXT("ffff5d") : Tank.bDeflects ? TEXT("ff5dff") : TEXT("ffffff"));
		}
		else if (Tank.Shield > 0) { Tank.Down = 0; }
		Tank.Shield = Shield;
		if (bNew)
		{
			Tank.Shown = Tank.At;
			MakeTank(Id, Tank);
		}
	}
}

/** 28 wide and 12 high in the plane of play, and 17 deep behind it. */
void AScorchField::MakeTank(int32 Id, FTank& Tank)
{
	const FLinearColor Color = ColorOf(Id);
	UMaterialInstanceDynamic* Paint = Painted(TEXT("/Game/Paint.Paint"), Color);
	UMaterialInstanceDynamic* Dark = Painted(TEXT("/Game/Paint.Paint"), Color * 0.5f);
	UMaterialInterface* Steel = Painted(TEXT("/Game/Paint.Paint"), FLinearColor(0.05f, 0.05f, 0.055f), 0.7f, 0.5f);
	Tank.Paints = { Paint, Dark };
	Tank.Body = Add<USceneComponent>(this, RootComponent);
	for (float Side : { 2.f, 15.f })
	{
		Part(Tank.Body, Cube, Steel, FVector(Side, 0, 2.7), FVector(4, 22.6, 5.0));
		for (float End : { -11.3f, 11.3f }) { Part(Tank.Body, Tube, Steel, FVector(Side, End, 2.7), FVector(5.0, 5.0, 4), FRotator(90, 0, 0)); }
	}
	for (int32 i = 0; i < 5; i++)
	{
		Part(Tank.Body, Tube, Painted(TEXT("/Game/Paint.Paint"), FLinearColor(0.2f, 0.2f, 0.21f), 0.8f, 0.4f), FVector(0, -10.4 + 5.2 * i, 2.7), FVector(3.6, 3.6, 0.8), FRotator(90, 0, 0));
	}
	Part(Tank.Body, Cube, Dark, FVector(8.5, 0, 5.5), FVector(16, 25, 2.6));
	Part(Tank.Body, Cube, Paint, FVector(8.5, 0, 7.4), FVector(14, 20, 2.2));
	Part(Tank.Body, Ball, Paint, FVector(8.5, 0, 8.6), FVector(12, 13, 9.0));
	Part(Tank.Body, Tube, Dark, FVector(9.5, -2, 13.0), FVector(4, 4, 1.2));
	Tank.Gun = Add<USceneComponent>(this, Tank.Body);
	// It turns where the gun of the flat field does
	Tank.Gun->SetRelativeLocation(FVector(6, 0, 10) * 10);
	Part(Tank.Gun, Tube, Paint, FVector(0, 9, 0), FVector(3.0, 3.0, 18), FRotator(0, 0, 90));
	Part(Tank.Gun, Tube, Steel, FVector(0, 17.2, 0), FVector(4.0, 4.0, 3), FRotator(0, 0, 90));

	Tank.BubblePaint = UMaterialInstanceDynamic::Create(LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Shield.Shield")), this);
	Tank.Bubble = Part(RootComponent, Pane, Tank.BubblePaint, FVector::ZeroVector, FVector(170, 170, 1), FRotator(90, 0, 0));
	Tank.Bubble->SetCastShadow(false);
	Tank.Bubble->SetTranslucentSortPriority(2);
}

/**
 * An explosion. Plasma and the bombs of a Funky Bomb glow in colours of their own, and what only moves dirt is a cloud of
 * dust without light, as in godot/explosion.gd.
 */
void AScorchField::Explode(FVector2D At, float Radius, const FString& Weapon, int32 Bomb)
{
	static const TSet<FString> Dusty = { TEXT("dirt-clod"), TEXT("dirt-ball"), TEXT("ton-of-dirt"), TEXT("riot-bomb"), TEXT("heavy-riot-bomb"), TEXT("riot-charge"),
		TEXT("riot-blast"), TEXT("baby-digger"), TEXT("digger"), TEXT("heavy-digger"), TEXT("dirt-charge"), TEXT("liquid-dirt"), TEXT("earth-disrupter") };
	static const TCHAR* Funky[] = { TEXT("ffa824"), TEXT("963cff"), TEXT("ff2418"), TEXT("ff46af") };
	const bool bDusty = Dusty.Contains(Weapon), bPlasma = Weapon == TEXT("plasma-blast"), bNuke = Weapon.EndsWith(TEXT("nuke"));
	const FLinearColor Hue = bPlasma ? FLinearColor(0.27f, 0.04f, 1) : Bomb >= 0 ? Hex(Funky[Bomb % 4]) : FLinearColor(1, 0.30f, 0.06f);
	Shake = FMath::Max(Shake, Radius / 13);
	FBlast Blast;
	Blast.At = At;
	Blast.Radius = Radius;
	Blast.Life = FMath::Clamp(Radius / 150 * 3.4f, 1.2f, 4.f) * (bDusty ? 0.75f : 1);
	Blast.bDusty = bDusty;
	Blast.Seed = FMath::FRandRange(0.f, 10.f);
	// The simulated smoke is dear, and is that of a large fire (or of the speck that warms it up)
	if (Gas && !bDusty && !bPlasma && Bomb < 0 && (Radius >= 60 || !Socket))
	{
		// The gas starts 100 above the bottom of its box, which is three times as wide as the explosion
		const float Scale = Radius / 100 * 7;
		// The smoke of the template drifts to the left: it is turned around when the wind blows to the right
		UNiagaraComponent* Made = UNiagaraFunctionLibrary::SpawnSystemAtLocation(this, Gas, Place(At.X, At.Y, 10) - FVector(0, 0, 100 * Scale),
			FRotator(0, Wind > 0 ? 180 : 0, 0), FVector(Scale), true, false);
		if (Made)
		{
			Made->SetVariableBool("DrawBounds", false);
			Made->SetVariableVec3("WorldSpaceSize", FVector(300, 430, 600));
			Made->SetVariableInt("ResolutionMaxAxis", GasSize);
			Made->Activate(true);
			Smokes.Add(Made);
			SmokeAges.Add(0);
		}
	}
	if (bBall)
	{
		Blast.Paint = UMaterialInstanceDynamic::Create(LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Fire.Fire")), this);
		Blast.Paint->SetVectorParameterValue("Place", FLinearColor(At.X, At.Y, Radius, 0));
		// The ways to burn of the web game (BURNS in client/components/fireFilm.ts)
		Blast.Paint->SetVectorParameterValue("Burn", bNuke ? FLinearColor(0.84f, 0.08f, 0.66f, 1.5f) : Bomb >= 0 ? FLinearColor(0.8f, 0.31f, 0.91f, 1) : FLinearColor(0.8f, 0.3f, 0.84f, 1));
		Blast.Paint->SetVectorParameterValue("More", FLinearColor(bNuke ? 0.76f : 0.68f, bNuke ? 0.85f : 0.5f, bPlasma || Bomb >= 0, bPlasma ? 0.85f : 0));
		Blast.Paint->SetVectorParameterValue("Hue", FLinearColor(Hue.R, Hue.G, Hue.B, bDusty));
		Blast.Paint->SetVectorParameterValue("Ground", Dust);
		Blast.Paint->SetVectorParameterValue("SkyLight", Hex(TEXT("8a78a8")));
		Blast.Paint->SetVectorParameterValue("SunColor", Hex(TEXT("ff9a4a")));
		const float Wide = Radius * 3.4f;
		Blast.Fire = Part(RootComponent, Pane, Blast.Paint, Before(At.X, At.Y) / 10, FVector(Wide, Wide, 1), FRotator(90, 0, 0));
		Blast.Fire->SetCastShadow(false);
		Blast.Fire->SetTranslucentSortPriority(5);
	}
	Blast.Light = Add<UPointLightComponent>(this, RootComponent);
	Blast.Light->SetWorldLocation(Place(At.X, At.Y - Radius * 0.35, -Radius * 0.75 - 60));
	Blast.Light->SetLightColor(Hue);
	Blast.Light->SetIntensityUnits(ELightUnits::Unitless);
	Blast.Light->SetAttenuationRadius((Radius * 4.2f + 160) * 14);
	Blast.Light->SetSourceRadius(Radius * 3);
	Blast.Light->SetVolumetricScatteringIntensity(0.6f);
	Blasts.Add(Blast);

	Marks[NextMark] = FVector4f(At.X, At.Y, 0, Radius);
	NextMark = (NextMark + 1) % 3;

	const float Size = Radius / 150;
	const int32 Hot = bDusty || bPlasma || Bomb >= 0 ? 0 : 36 + 190 * Size, All = Hot + 24 + 130 * Size;
	for (int32 i = 0; i < All; i++)
	{
		const bool bHot = i < Hot;
		FVector Way = FMath::VRand();
		Way.Z = FMath::Abs(Way.Z) * 1.1 - 0.2;
		Way.X *= 0.6;
		const float Speed = (bHot ? 260 + 620 * Size : 180 + 440 * Size) * FMath::FRandRange(0.15f, 1.f) * 10;
		Pieces.Add({ Place(At.X, At.Y) + FMath::VRand() * Radius * 3.5, Way * Speed, FMath::VRand(), 0, FMath::FRandRange(0.6f, 1.f) * (bHot ? 1.7f : 2.4f),
			bHot ? FMath::FRandRange(0.4f, 1.f) : FMath::FRandRange(1.f, 5.f), bHot });
	}
}

void AScorchField::Tick(float Delta)
{
	Super::Tick(Delta);
	// The first frames make the programs of the graphics chip, and are long
	Clock = Clock == 0 ? FPlatformTime::Seconds() : Clock;
	if (!bWarm && FPlatformTime::Seconds() - Clock > Wait / 2)
	{
		bWarm = true;
		if (const FShape* Shape = Shapes.Find(TEXT("napalm"))) { ShowShape(Early, *Shape, FVector2D(1272, 714), 0, 0.2f); }
		for (const TCHAR* Each : { TEXT("/Game/Shield.Shield"), TEXT("/Game/Beam.Beam"), TEXT("/Game/Flames.Flames") })
		{
			UMaterialInterface* Paint = UMaterialInstanceDynamic::Create(LoadObject<UMaterialInterface>(nullptr, Each), this);
			Specks.Add(Part(RootComponent, Pane, Paint, Before(1274, 716) / 10, FVector(4, 4, 1), FRotator(90, 0, 0)));
		}
		Explode(FVector2D(1270, 712), 3);
		Shake = 0;
		Marks.Init(FVector4f(0, 0, 0, 0), 3);
	}
	if (!Socket && FPlatformTime::Seconds() - Clock > Wait)
	{
		Drop(Early);
		for (UStaticMeshComponent* Each : Specks) { Each->DestroyComponent(); }
		Specks.Reset();
		for (UNiagaraComponent* Each : Smokes) { Each->DestroyComponent(); }
		Smokes.Reset();
		SmokeAges.Reset();
		Connect();
	}
	ShowLand();
	if (Falling >= 0)
	{
		Falling += Delta;
		if (!Land.Fall(Falling))
		{
			Falling = -1;
			Shake = FMath::Max(Shake, 3.f);
		}
	}
	ShowTanks(Delta);
	ShowShots(Delta);
	ShowBlasts(Delta);
	ShowBeams(Delta);
	ShowBurns(Delta);
	ShowPieces(Delta);
	Shake = FMath::Max(0.f, Shake - Delta * (4 + Shake * 2.5f));
	Take(Delta);
}

void AScorchField::ShowLand()
{
	if (Land.Planes.IsEmpty()) { return; }
	const int32 Before = Land.Remade;
	Land.Remade = 0;
	const double Start = FPlatformTime::Seconds();
	Land.Remake([this](int32 Piece, UE::Geometry::FDynamicMesh3&& Mesh)
	{
		static bool bTold = false;
		if (!bTold)
		{
			bTold = true;
			int32 Right = 0, All = 0;
			for (int32 Id : Mesh.TriangleIndicesItr())
			{
				Right += Mesh.GetTriNormal(Id).Dot(FVector3d(Mesh.GetVertexNormal(Mesh.GetTriangle(Id).A))) > 0;
				All++;
			}
			UE_LOG(LogScorch, Display, TEXT("Triangles that face outwards: %d of %d"), Right, All);
		}
		Ground[Piece]->SetMesh(MoveTemp(Mesh));
	});
	if (Land.Remade > 0)
	{
		const double All = (FPlatformTime::Seconds() - Start) * 1000;
		Now.WorstLand = FMath::Max(Now.WorstLand, All);
		if (Before == 0) { UE_LOG(LogScorch, Display, TEXT("The land: %d pieces, %d triangles, %.1f ms"), Land.Remade, Land.Triangles, All); }
	}
}

void AScorchField::ShowTanks(float Delta)
{
	for (auto& Each : Tanks)
	{
		FTank& Tank = Each.Value;
		Tank.Shown.X = FMath::FInterpConstantTo(Tank.Shown.X, Tank.At.X, Delta, 160);
		if (Tank.Shown.Y < Tank.At.Y)
		{
			Tank.Speed += Gravity * Delta;
			Tank.Shown.Y = FMath::Min(Tank.At.Y, Tank.Shown.Y + Tank.Speed * Delta);
		}
		else
		{
			Tank.Shown.Y = Tank.At.Y;
			Tank.Speed = 0;
		}
		// Its middle is in the plane of play
		Tank.Body->SetWorldLocation(Place(Tank.Shown.X, Tank.Shown.Y, -8.5));
		Tank.Gun->SetRelativeRotation(FRotator(0, 0, -Tank.Angle));
		const bool bAlive = Tank.Energy > 0;
		Tank.Gun->SetVisibility(bAlive, true);
		if (!bAlive && !Tank.bDark)
		{
			Tank.bDark = true;
			for (UMaterialInstanceDynamic* Paint : Tank.Paints) { Paint->SetVectorParameterValue("Color", FLinearColor(0.012f, 0.011f, 0.01f)); }
		}
		// Its shield grows out of the tank and a little past its size, and bursts as it comes down
		constexpr float GrowTime = 0.9f, FallTime = 1;
		Tank.Up += Delta;
		Tank.Down += Delta;
		for (FLinearColor* Hit : { &Tank.Hits[0], &Tank.Hits[1], &Tank.Bounce }) { Hit->G += Delta; }
		const bool bUp = Tank.Shield > 0 && bAlive;
		Tank.Bubble->SetVisibility(bUp || Tank.Down < FallTime);
		if (!bUp && Tank.Down >= FallTime) { continue; }
		const float Burst = bUp ? 0 : Tank.Down / FallTime, Grown = bUp ? FMath::Min(1.f, Tank.Up / GrowTime) : 1;
		const float Scale = FMath::Max(0.01f, 1 + 2.7f * FMath::Cube(Grown - 1) + 1.7f * FMath::Square(Grown - 1) + 0.12f * Burst);
		float Strong = (50 + 205 * Tank.Left) / 255;
		if (Tank.Left < 0.35f && bUp)
		{
			// It flickers when it is weak
			const int32 Step = int32(GetWorld()->GetTimeSeconds() / 0.055);
			FRandomStream Same(Step * 31 + Each.Key);
			Strong *= Same.GetFraction() < 0.35f * (1 - Tank.Left / 0.35f) + 0.1f ? 0.15f : 0.7f + 0.3f * Same.GetFraction();
		}
		// Around the tank, 9 over its bottom as in the web game (shieldRing), though the rules measure it from there
		const bool bBars = Tank.Kind == 2;
		const float Size = bBars ? 1 : (Tank.bThick ? 28.5f : 26.5f) * Scale;
		const FVector2D At = Tank.Shown - FVector2D(0, bBars ? 15 : 9 - (1 - FMath::Min(1.f, Scale)) * 3);
		Tank.Bubble->SetWorldLocation(Before(At.X, At.Y, ShieldAhead));
		Tank.BubblePaint->SetVectorParameterValue("Place", FLinearColor(At.X, At.Y, Size, 0));
		Tank.BubblePaint->SetVectorParameterValue("Color", FLinearColor(Tank.Color.R, Tank.Color.G, Tank.Color.B, Tank.bThick));
		Tank.BubblePaint->SetVectorParameterValue("State", FLinearColor(Strong * FMath::Min(1.f, Grown * 2), Burst, Tank.Kind, Each.Key * 101 + 7));
		Tank.BubblePaint->SetVectorParameterValue("Hit0", Tank.Hits[0]);
		Tank.BubblePaint->SetVectorParameterValue("Hit1", Tank.Hits[1]);
		Tank.BubblePaint->SetVectorParameterValue("Bounce", FLinearColor(Tank.Bounce.R, Tank.Bounce.G, Tank.Bounce.G < 1.8f ? Tank.Bounce.A : 0, 0));
	}
}

/** Something strikes the shield of a tank: where on its rim is told by where it is from the middle. */
void AScorchField::Strike(FTank& Tank, FVector2D At, float Key)
{
	Tank.Hits[1] = Tank.Hits[0];
	Tank.Hits[0] = FLinearColor(AngleOf(At - Tank.At + FVector2D(0, 9)), 0, FMath::Fmod(Key, 97.f), 1);
}

void AScorchField::Drop(FShot& Shot)
{
	if (Shot.Body) { Shot.Body->DestroyComponent(); }
	if (Shot.Fire) { Shot.Fire->DestroyComponent(); }
	if (Shot.Light) { Shot.Light->DestroyComponent(); }
	Shot.Body = Shot.Fire = nullptr;
	Shot.Light = nullptr;
}

/**
 * The shots as the server tells them, 20 times a second. How they turn, which are the warheads of a weapon that has split,
 * and what a shield does to them is worked out as in client/components/projectiles.ts and shieldEvents.ts.
 */
void AScorchField::TellShots(const TArray<TSharedPtr<FJsonValue>>& Told)
{
	TMap<int32, FShot> Next;
	TArray<int32> Fresh;
	for (const TSharedPtr<FJsonValue>& Each : Told)
	{
		const TSharedPtr<FJsonObject> One = Each->AsObject();
		const int32 Id = One->GetIntegerField(TEXT("id"));
		const FVector2D To(One->GetNumberField(TEXT("x")), One->GetNumberField(TEXT("y")));
		FShot Shot;
		const bool bKnown = Shots.RemoveAndCopyValue(Id, Shot);
		Shot.Weapon = One->GetStringField(TEXT("weapon"));
		Shot.Owner = One->GetIntegerField(TEXT("owner"));
		Shot.bLanded = One->HasField(TEXT("landed"));
		One->TryGetNumberField(TEXT("part"), Shot.Part);
		Shot.Before = Shot.From;
		Shot.From = bKnown ? Shot.To : To;
		Shot.To = To;
		Shot.Told = bKnown ? Shot.Told + 1 : 1;
		const FTank* From = Tanks.Find(Shot.Owner);
		const FVector2D Gone = Shot.To - Shot.From;
		if (!bKnown) { Shot.ToAngle = From ? -FMath::DegreesToRadians(From->Angle) : -PI / 2; }
		Shot.FromAngle = Shot.ToAngle;
		if (Gone.Size() > 0.5) { Shot.ToAngle = AngleOf(Gone); }
		// From where a shot is first told to where it is next, it has flown the same way
		if (Shot.Told == 2) { Shot.FromAngle = Shot.ToAngle; }
		Shot.Turned += Shot.Turning;
		Shot.Turning = Gone.Size() * (Gone.X < 0 ? -1 : 1);
		if (!bKnown && Shapes.Contains(Shot.Weapon + TEXT("|warhead"))) { Fresh.Add(Id); }

		const FVector2D In = Shot.From - Shot.Before, Out = Gone;
		if (Shot.Told > 2 && !Shot.bLanded && FVector2D::DotProduct(In.GetSafeNormal(), Out.GetSafeNormal()) < 0.3)
		{
			// It came in and went out again: off the ring of a Force Shield
			for (auto& Other : Tanks)
			{
				FTank& Tank = Other.Value;
				const FVector2D Off = Shot.From - Tank.At;
				if (Tank.Shield <= 0 || !Tank.bDeflects || Other.Key == Shot.Owner || Off.Size() > ShieldRadius + 24) { continue; }
				if (FVector2D::DotProduct(In, Off) >= 0 || FVector2D::DotProduct(Out, Shot.To - Tank.At) <= 0) { continue; }
				Tank.Bounce = FLinearColor(AngleOf(Off + FVector2D(0, 9)), 0.2f, 0, 1);
				break;
			}
		}
		Next.Add(Id, MoveTemp(Shot));
	}
	// Those that are gone: stopped by a plain shield they were flying into, when there is one
	for (auto& Each : Shots)
	{
		FShot& Shot = Each.Value;
		const FVector2D Last = Shot.To, Go = (Shot.To - Shot.From) * 1.5;
		for (auto& Other : Tanks)
		{
			FTank& Tank = Other.Value;
			if (Tank.Shield <= 0 || Tank.bDeflects || Tank.Kind > 0 || Other.Key == Shot.Owner || Shot.bLanded) { continue; }
			const double Along = FMath::Clamp(FVector2D::DotProduct(Tank.At - Last, Go) / FMath::Max(1.0, Go.SizeSquared()), 0.0, 1.0);
			if (FVector2D::Distance(Last + Go * Along, Tank.At) > ShieldRadius + 1) { continue; }
			Strike(Tank, Last, Each.Key * 13);
			break;
		}
		Drop(Shot);
	}
	// Two or more new ones of the same weapon and player at once are warheads, and so is the one they came from
	for (int32 Id : Fresh)
	{
		const FString Weapon = Next[Id].Weapon;
		const int32 Whose = Next[Id].Owner;
		int32 Same = 0;
		for (int32 Other : Fresh) { Same += Next[Other].Weapon == Weapon && Next[Other].Owner == Whose; }
		if (Same < 2) { continue; }
		for (auto& Each : Next)
		{
			FShot& Shot = Each.Value;
			if (Shot.Weapon != Weapon || Shot.Owner != Whose || Shot.bWarhead) { continue; }
			Shot.bWarhead = true;
			if (Shot.Told < 2) { continue; }
			for (float Side : { -1.f, 1.f })
			{
				FShot& Case = Cases.AddDefaulted_GetRef();
				Case.From = Shot.From;
				Case.To = Shot.To;
				Case.ToAngle = Shot.ToAngle;
				Case.Side = Side;
			}
		}
	}
	Shots = MoveTemp(Next);
	ShotsAge = 0;
}

/** A weapon as the web game draws it, on a pane in the plane of play that the lights of the scene fall on. */
void AScorchField::ShowShape(FShot& Shot, const FShape& Shape, FVector2D At, float Angle, float Size)
{
	if (!Shot.Body)
	{
		UMaterialInstanceDynamic* Paint = UMaterialInstanceDynamic::Create(LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Shot.Shot")), this);
		Shot.Body = Part(RootComponent, Pane, Paint, FVector::ZeroVector, FVector(44, 44, 1), FRotator(90, 0, 0));
		Shot.Body->SetCastShadow(false);
	}
	UMaterialInstanceDynamic* Paint = PaintOf(Shot.Body);
	const FLinearColor Rect = Shape.Places[int32(GetWorld()->GetTimeSeconds() / 0.035) % Shape.Places.Num()];
	const FLinearColor Where(At.X, At.Y, 1, 0), Turn(FMath::Cos(Angle), FMath::Sin(Angle), Size / 8, 0);
	Shot.Body->SetWorldLocation(Place(At.X, At.Y));
	Paint->SetVectorParameterValue("Place", Where);
	Paint->SetVectorParameterValue("Turn", Turn);
	Paint->SetVectorParameterValue("Rect", Rect);
	Paint->SetVectorParameterValue("Point", FLinearColor(Shape.Point.X, Shape.Point.Y, 0, 0));
	const bool bFire = !Shot.bLanded && (Shape.Flame.B > 0 || Shape.Halo.B > 0);
	if (bFire && !Shot.Fire)
	{
		UMaterialInstanceDynamic* Glow = UMaterialInstanceDynamic::Create(LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Engine.Engine")), this);
		Shot.Fire = Part(RootComponent, Pane, Glow, FVector::ZeroVector, FVector(90, 90, 1), FRotator(90, 0, 0));
		Shot.Fire->SetCastShadow(false);
		Shot.Fire->SetTranslucentSortPriority(1);
		FLinearColor Flame = Shape.Flame;
		Flame.A = Shot.Owner * 1.7f + Shot.Part;
		Glow->SetVectorParameterValue("Flame", Flame);
		Glow->SetVectorParameterValue("Halo", Shape.Halo);
		Glow->SetVectorParameterValue("Color", Shape.Color);
		Shot.Light = Add<UPointLightComponent>(this, RootComponent);
		Shot.Light->SetIntensityUnits(ELightUnits::Unitless);
		Shot.Light->SetLightColor(Shape.Flame.B > 0 ? FLinearColor(1, 0.45f, 0.14f) : Shape.Color);
		Shot.Light->SetAttenuationRadius(1100);
		Shot.Light->SetIntensity(16000);
		Shot.Light->SetCastShadows(false);
	}
	if (Shot.Fire)
	{
		Shot.Fire->SetVisibility(bFire);
		Shot.Light->SetVisibility(bFire);
		// Behind the weapon, so that the root of the flame is hidden by it
		Shot.Fire->SetWorldLocation(Before(At.X, At.Y, -1));
		PaintOf(Shot.Fire)->SetVectorParameterValue("Place", Where);
		PaintOf(Shot.Fire)->SetVectorParameterValue("Turn", Turn);
		const FVector2D Tail = At + FVector2D(Turn.R, Turn.G) * (Shape.Flame.R - Shape.Flame.B * 0.5);
		Shot.Light->SetWorldLocation(Place(Tail.X, Tail.Y, -14));
	}
}

void AScorchField::ShowShots(float Delta)
{
	ShotsAge += Delta;
	const float Past = FMath::Min(1.f, ShotsAge / ShotsInterval);
	for (auto& Each : Shots)
	{
		FShot& Shot = Each.Value;
		const FShape* Shape = Shapes.Find(Shot.Part >= 0 ? FString::Printf(TEXT("part|%d"), Shot.Part % 4) : Shot.bWarhead ? Shot.Weapon + TEXT("|warhead") : Shot.Weapon);
		const FString Kind = Kinds.FindRef(Shot.Weapon);
		// What has spilled or pours out is seen by itself
		const bool bSeen = Shape && !(Shot.bLanded && (Kind == TEXT("napalm") || Kind == TEXT("liquid")));
		if (!bSeen)
		{
			Drop(Shot);
			continue;
		}
		const float Size = ShapeSize * (Shot.bLanded && (Kind == TEXT("digger") || Kind == TEXT("sandhog")) ? 0.6f : 1);
		FVector2D At = FMath::Lerp(Shot.From, Shot.To, Past);
		float Angle = Shot.FromAngle + FMath::FindDeltaAngleRadians(Shot.FromAngle, Shot.ToAngle) * Past;
		if (Shape->bTumbles) { Angle = (Shot.Turned + Shot.Turning * Past) / (Shot.bLanded ? Shape->Half * Size : 45); }
		// A ball that is larger than the server knows rolls on the ground, not in it
		if (Shot.bLanded && Kind == TEXT("roller")) { At.Y -= Shape->Half * Size - 3; }
		ShowShape(Shot, *Shape, At, Angle, Size);
	}
	// The two halves of the case of a weapon that has split
	constexpr float CaseTime = 0.65f;
	for (int32 i = Cases.Num() - 1; i >= 0; i--)
	{
		FShot& Case = Cases[i];
		Case.Age += Delta;
		const FShape* Shape = Shapes.Find(TEXT("case"));
		if (Case.Age > CaseTime || !Shape)
		{
			Drop(Case);
			Cases.RemoveAt(i);
			continue;
		}
		const float T = Case.Age;
		const FVector2D Out = FVector2D(-FMath::Sin(Case.ToAngle), FMath::Cos(Case.ToAngle)) * Case.Side;
		const FVector2D At = Case.To + (Case.To - Case.From) / ShotsInterval * T * 0.55 + Out * (2 + 42 * T) + FVector2D(0, 130 * T * T);
		ShowShape(Case, *Shape, At, Case.ToAngle + (Case.Side > 0 ? PI : 0) + Case.Side * T * 7, ShapeSize * FMath::Min(1.f, 3 - 3 * T / CaseTime));
	}
}

/** The Napalm of a shot as it is told, 20 times a second: how deep it is in each column. Tongues of fire stand on it. */
void AScorchField::Burn(int32 Id, int32 X, const TArray<TSharedPtr<FJsonValue>>& Depths)
{
	FBurn& Made = Burns.FindOrAdd(Id);
	Made.Age = 0;
	if (!Made.Paint)
	{
		Made.Paint = UMaterialInstanceDynamic::Create(LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Flames.Flames")), this);
		Made.Light = Add<UPointLightComponent>(this, RootComponent);
		Made.Light->SetIntensityUnits(ELightUnits::Unitless);
		Made.Light->SetLightColor(FLinearColor(1, 0.30f, 0.06f));
		Made.Light->SetAttenuationRadius(3600);
	}
	constexpr int32 Apart = 7, Size = 44;
	const FTerrain& Play = Land.Planes[FLand::InFront];
	const int32 Count = Depths.Num() / Apart + 1;
	for (int32 i = 0; i < Count; i++)
	{
		const int32 At = FMath::Min(i * Apart, Depths.Num() - 1);
		if (!Made.Tongues.IsValidIndex(i))
		{
			UStaticMeshComponent* Tongue = Part(RootComponent, Pane, Made.Paint, FVector::ZeroVector, FVector(Size, Size, 1), FRotator(90, 0, 0));
			Tongue->SetCastShadow(false);
			Tongue->SetTranslucentSortPriority(3);
			Made.Tongues.Add(Tongue);
		}
		// Now before the plane of play and now behind it, as the land has a depth. The shader draws it where it is seen
		const double Ahead = 12 - 9 * (i % 4), Top = Play.Top(FMath::Clamp(X + At, 0, 1279) + FLand::Beside);
		Made.Tongues[i]->SetWorldLocation(Before(X + At, Top - Size / 2 + 1, Ahead));
		Made.Tongues[i]->SetVisibility(Depths.Num() > 0 && Depths[At]->AsNumber() > 0);
	}
	for (int32 i = Count; i < Made.Tongues.Num(); i++) { Made.Tongues[i]->SetVisibility(false); }
	const int32 Middle = FMath::Clamp(X + Depths.Num() / 2, 0, 1279);
	Made.Light->SetWorldLocation(Place(Middle, Play.Top(Middle + FLand::Beside) - 26, -24));
}

void AScorchField::ShowBurns(float Delta)
{
	constexpr float BurnTime = 0.9f;
	for (auto It = Burns.CreateIterator(); It; ++It)
	{
		FBurn& Each = It.Value();
		Each.Age += Delta;
		if (Each.Age > BurnTime)
		{
			for (UStaticMeshComponent* Tongue : Each.Tongues) { Tongue->DestroyComponent(); }
			Each.Light->DestroyComponent();
			It.RemoveCurrent();
			continue;
		}
		Each.Paint->SetVectorParameterValue("State", FLinearColor(Each.Age, BurnTime, 44, 0));
		Each.Light->SetIntensity(420000 * (1 - Each.Age / BurnTime) * FMath::FRandRange(0.85f, 1.f));
	}
}

void AScorchField::ShowBeams(float Delta)
{
	for (int32 i = Beams.Num() - 1; i >= 0; i--)
	{
		FBeam& Beam = Beams[i];
		Beam.Age += Delta;
		if (Beam.Age > Beam.Life)
		{
			Beam.Body->DestroyComponent();
			for (UPointLightComponent* Light : Beam.Lights) { Light->DestroyComponent(); }
			Beams.RemoveAt(i);
			continue;
		}
		float Left = FMath::Clamp((Beam.Life - Beam.Age) / 0.42f, 0.f, 1.f);
		if (Beam.Kind == 1)
		{
			// Lightning flickers, and strikes a second way
			Left *= 0.55f + 0.45f * FMath::Abs(FMath::Sin(Beam.Age * 40));
			Flash = FMath::Max(Flash, Left * 0.8f);
			Sky->SetScalarParameterValue("Flash", Flash);
		}
		PaintOf(Beam.Body)->SetVectorParameterValue("State", FLinearColor(Beam.Kind, Beam.Age, Left, Beam.Key));
		for (UPointLightComponent* Light : Beam.Lights) { Light->SetIntensity((Beam.Kind == 1 ? 1100000 : 420000) * Left); }
	}
}

void AScorchField::ShowBlasts(float Delta)
{
	Flash = 0;
	for (int32 i = Blasts.Num() - 1; i >= 0; i--)
	{
		FBlast& Blast = Blasts[i];
		Blast.Age += Delta;
		const float Age = Blast.Age;
		if (Age > FMath::Max(Blast.Life, 2.6f))
		{
			if (Blast.Fire) { Blast.Fire->DestroyComponent(); }
			Blast.Light->DestroyComponent();
			Blasts.RemoveAt(i);
			continue;
		}
		if (Blast.Paint) { Blast.Paint->SetVectorParameterValue("Clock", FLinearColor(Age, Blast.Life, Blast.Seed, FMath::Sign(Sun.X - Blast.At.X))); }
		const float Flicker = 0.88f + 0.12f * FMath::Sin(Age * 37) * FMath::Sin(Age * 23);
		const float Bright = (9 * FMath::Exp(-Age * 7) + 4.2f * FMath::Exp(-Age * 3.4f / Blast.Life) * FMath::Max(0.f, 1 - Age / Blast.Life)) * Flicker;
		Blast.Light->SetIntensity((Blast.bDusty ? 0 : Bright) * FMath::Square(Blast.Radius * 10) * Glare);
		if (!Blast.bDusty) Flash = FMath::Max(Flash, FMath::Exp(-Age * 6) * FMath::Clamp(Blast.Radius / 150, 0.f, 1.f));
	}
	Sky->SetScalarParameterValue("Flash", Flash);
	Sky->SetScalarParameterValue("Wind", Wind);
	for (int32 i = Smokes.Num() - 1; i >= 0; i--)
	{
		SmokeAges[i] += Delta;
		if (SmokeAges[i] < 8) { continue; }
		Smokes[i]->DestroyComponent();
		Smokes.RemoveAt(i);
		SmokeAges.RemoveAt(i);
	}
	FLinearColor Heats(0, 0, 0, 0);
	static float Dug[3] = {};
	for (int32 i = 0; i < 3; i++)
	{
		const FName Name(*FString::Printf(TEXT("Blast%d"), i));
		// It is seen when the fire has gone, and cools in some seconds
		Dug[i] = Marks[i].W > 0 ? Dug[i] + Delta : 0;
		Heats.Component(i) = FMath::SmoothStep(0.4f, 0.8f, Dug[i]) * FMath::Exp(-Dug[i] * 0.5f);
		Dirt->SetVectorParameterValue(Name, Dug[i] > 0.8f ? FLinearColor(Marks[i].X, Marks[i].Y, Marks[i].Z, Marks[i].W) : FLinearColor(0, 0, 0, 0));
	}
	Dirt->SetVectorParameterValue("Heats", Heats);
}

void AScorchField::ShowPieces(float Delta)
{
	TArray<FTransform> Hot, Cold;
	for (int32 i = Pieces.Num() - 1; i >= 0; i--)
	{
		FPiece& Each = Pieces[i];
		Each.Age += Delta;
		if (Each.Age > Each.Life)
		{
			Pieces.RemoveAtSwap(i);
			continue;
		}
		Each.Way.Z -= (Each.bHot ? 520 : 760) * 10 * Delta;
		Each.Way *= FMath::Exp(-Delta * 0.35);
		Each.At += Each.Way * Delta;
		const float Left = FMath::Min(1.f, 3 * (1 - Each.Age / Each.Life));
		if (Each.bHot) { Hot.Add(FTransform(Each.Way.Rotation(), Each.At, FVector(1.1, 0.17, 0.17) * Each.Size * Left)); }
		else { Cold.Add(FTransform(FQuat(Each.Turn, Each.Age * 7), Each.At, FVector(0.1, 0.13, 0.08) * Each.Size * Left)); }
	}
	auto Show = [](UInstancedStaticMeshComponent* In, const TArray<FTransform>& Those)
	{
		if (Those.IsEmpty() && In->GetInstanceCount() == 0) { return; }
		In->ClearInstances();
		if (Those.Num()) { In->AddInstances(Those, false, true); }
	};
	Show(Sparks, Hot);
	Show(Stones, Cold);
}

/** Takes the pictures, and tells how long the frames of each part of the round took. */
void AScorchField::Take(float Delta)
{
	if (Began < 0) { return; }
	const double Seconds = FPlatformTime::Seconds() - Began;
	const double Chip = FPlatformTime::ToMilliseconds(RHIGetGPUFrameCycles());
	Now.Frames++;
	Now.Chip += Chip;
	Now.WorstChip = FMath::Max(Now.WorstChip, Chip);
	Now.Game += FPlatformTime::ToMilliseconds(GGameThreadTime);
	Now.Render += FPlatformTime::ToMilliseconds(GRenderThreadTime);
	Now.WorstFrame = FMath::Max(Now.WorstFrame, double(FApp::GetDeltaTime() * 1000));
	if (Parts.IsValidIndex(NextPart) && Seconds > Parts[NextPart])
	{
		UE_LOG(LogScorch, Display, TEXT("Until %.2f s: %d frames; graphics chip %.2f ms, at most %.2f; game %.2f ms, drawing thread %.2f ms; longest frame %.1f ms; land at most %.1f ms"),
			Parts[NextPart], Now.Frames, Now.Chip / Now.Frames, Now.WorstChip, Now.Game / Now.Frames, Now.Render / Now.Frames, Now.WorstFrame, Now.WorstLand);
		NextPart++;
		Now = {};
	}
	if (Profile > 0 && Seconds > Profile)
	{
		Profile = -1;
		GEngine->Exec(GetWorld(), TEXT("ProfileGPU"));
	}
	if (Times.IsValidIndex(NextTime) && Seconds > Times[NextTime])
	{
		FScreenshotRequest::RequestScreenshot(FString::Printf(TEXT("%s-%.1f.png"), *Pictures, Times[NextTime]), false, false);
		NextTime++;
	}
	const double Last = FMath::Max(Parts.Num() ? Parts.Last() : 0.f, Times.Num() ? Times.Last() : 0.f);
	if (Last > 0 && Seconds > Last + 1) { FPlatformMisc::RequestExit(false); }
}

void AScorchHud::DrawHUD()
{
	Super::DrawHUD();
	const float Scale = Canvas->SizeX / 1280.f;
	UFont* Font = GEngine->GetMediumFont();
	for (TActorIterator<AScorchField> It(GetWorld()); It; ++It)
	{
		DrawText(It->Status, FLinearColor::White, 24 * Scale, 16 * Scale, Font, 1.6f * Scale);
		for (const auto& Each : It->Tanks)
		{
			const FTank& Tank = Each.Value;
			if (Tank.Energy <= 0) { continue; }
			const FVector2D At = (Tank.Shown + FVector2D(0, Tank.Shield > 0 ? -47 : -34)) * Scale;
			const FString Name = It->Names.FindRef(Each.Key);
			float Wide = 0, High = 0;
			GetTextSize(Name, Wide, High, Font, Scale);
			DrawText(Name, FLinearColor(0, 0, 0, 0.8f), At.X - Wide / 2 + Scale, At.Y - High - Scale, Font, Scale);
			DrawText(Name, FMath::Lerp(AScorchField::ColorOf(Each.Key), FLinearColor::White, 0.7f), At.X - Wide / 2, At.Y - High - 2 * Scale, Font, Scale);
			DrawRect(FLinearColor(0, 0, 0, 0.55f), At.X - 17 * Scale, At.Y, 34 * Scale, 4 * Scale);
			DrawRect(FMath::Lerp(FLinearColor(0.8f, 0.03f, 0.02f), FLinearColor(0.1f, 1.f, 0.2f), Tank.Energy / 100), At.X - 16 * Scale, At.Y + Scale, 32 * Scale * Tank.Energy / 100, 2 * Scale);
		}
	}
}
