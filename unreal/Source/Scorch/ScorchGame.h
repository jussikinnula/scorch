#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "GameFramework/GameModeBase.h"
#include "GameFramework/HUD.h"
#include "Land.h"
#include "ScorchGame.generated.h"

class FJsonObject;
class IWebSocket;
class UDirectionalLightComponent;
class UDynamicMeshComponent;
class UInstancedStaticMeshComponent;
class UMaterialInstanceDynamic;
class UNiagaraComponent;
class UNiagaraSystem;
class UPointLightComponent;
class UStaticMesh;
class UStaticMeshComponent;

UCLASS()
class AScorchGame : public AGameModeBase
{
	GENERATED_BODY()
public:
	AScorchGame();
	virtual void BeginPlay() override;
};

/** The names and the energy of the tanks, and what the round is at. */
UCLASS()
class AScorchHud : public AHUD
{
	GENERATED_BODY()
public:
	virtual void DrawHUD() override;
};

/** A tank as the server tells it, and how it is shown. */
USTRUCT()
struct FTank
{
	GENERATED_BODY()
	FVector2D At = FVector2D::ZeroVector, Shown = FVector2D::ZeroVector;
	float Angle = 90, Energy = 100, Shield = 0, ShieldMax = 0, Speed = 0;
	UPROPERTY() TObjectPtr<USceneComponent> Body;
	UPROPERTY() TObjectPtr<USceneComponent> Gun;
	UPROPERTY() TObjectPtr<UStaticMeshComponent> Bubble;
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> BubblePaint;
	UPROPERTY() TArray<TObjectPtr<UMaterialInstanceDynamic>> Paints;
	bool bDark = false;
	/** The look of its shield: whether it is thick, 0 for a bubble, 1 for a Super Mag and 2 for the bars of a Mag Deflector. */
	bool bThick = false, bDeflects = false;
	int32 Kind = 0;
	FLinearColor Color = FLinearColor::White;
	/** How long it has been up, and how long ago it came down; how much was left of it. */
	float Up = 10, Down = 10, Left = 1;
	/** What has struck it, the angle, how long ago, a number of its own, and 1; and a shot that it threw back. */
	FLinearColor Hits[2] = { FLinearColor(0, 9, 0, 0), FLinearColor(0, 9, 0, 0) };
	FLinearColor Bounce = FLinearColor(0, 9, 0, 0);
};

/** An explosion that is seen: its fire, its light, and what it throws. */
USTRUCT()
struct FBlast
{
	GENERATED_BODY()
	FVector2D At = FVector2D::ZeroVector;
	float Radius = 0, Age = 0, Life = 1, Seed = 0;
	bool bDusty = false;
	UPROPERTY() TObjectPtr<UStaticMeshComponent> Fire;
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> Paint;
	UPROPERTY() TObjectPtr<UPointLightComponent> Light;
};

struct FPiece
{
	FVector At, Way, Turn;
	float Age, Life, Size;
	bool bHot;
};

/** The shape of a weapon in flight, from godot/shapes.json. */
struct FShape
{
	TArray<FLinearColor> Places;
	FVector2D Point = FVector2D::ZeroVector;
	float Half = 3;
	bool bTumbles = false;
	FLinearColor Flame = FLinearColor(0, 0, 0, 0), Halo = FLinearColor(0, 0, 0, 0), Color = FLinearColor::Black;
};

/** A weapon in flight, or the case of one that has split as it falls away. */
USTRUCT()
struct FShot
{
	GENERATED_BODY()
	/** Where it was told to be the last three times. */
	FVector2D Before = FVector2D::ZeroVector, From = FVector2D::ZeroVector, To = FVector2D::ZeroVector;
	FString Weapon;
	int32 Owner = -1, Part = -1, Told = 1;
	bool bLanded = false, bWarhead = false;
	float FromAngle = 0, ToAngle = 0, Turned = 0, Turning = 0;
	/** Of a case: how long it has fallen, and to which side. */
	float Age = 0, Side = 0;
	UPROPERTY() TObjectPtr<UStaticMeshComponent> Body;
	UPROPERTY() TObjectPtr<UStaticMeshComponent> Fire;
	UPROPERTY() TObjectPtr<UPointLightComponent> Light;
};

/** Napalm that burns where it has run. */
USTRUCT()
struct FBurn
{
	GENERATED_BODY()
	float Age = 0;
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> Paint;
	UPROPERTY() TArray<TObjectPtr<UStaticMeshComponent>> Tongues;
	UPROPERTY() TObjectPtr<UPointLightComponent> Light;
};

USTRUCT()
struct FBeam
{
	GENERATED_BODY()
	FVector2D From = FVector2D::ZeroVector, To = FVector2D::ZeroVector;
	int32 Kind = 0;
	float Age = 0, Life = 0.45f, Key = 0;
	UPROPERTY() TObjectPtr<UStaticMeshComponent> Body;
	UPROPERTY() TArray<TObjectPtr<UPointLightComponent>> Lights;
};

/** Shows the playing field of a game that it watches, with a depth. A pixel of the field is 10 cm: x goes to the right,
 *  y down, and the plane of play is where X of the world is 0. */
UCLASS()
class AScorchField : public AActor
{
	GENERATED_BODY()
public:
	AScorchField();
	virtual void BeginPlay() override;
	virtual void Tick(float Delta) override;
	virtual void CalcCamera(float Delta, FMinimalViewInfo& View) override;

	UPROPERTY() TMap<int32, FTank> Tanks;
	TMap<int32, FString> Names;
	FString Status = TEXT("Connecting...");

	static FVector Place(double X, double Y, double Deep = 0) { return FVector(Deep, X - 640, 720 - Y) * 10; }
	static FLinearColor ColorOf(int32 Id);

private:
	UPROPERTY() TArray<TObjectPtr<UObject>> Kept;
	FLand Land;
	TSharedPtr<IWebSocket> Socket;
	FString Server;
	double Clock = 0;
	bool bWarm = false, bBall = true;
	int32 GasSize = 192;
	float Wait = 12, Glare = 0.9f, Falling = -1, ShotsAge = 0, Shake = 0, Wind = 0, Flash = 0;
	double Began = -1;
	UPROPERTY() TMap<int32, FShot> Shots;
	UPROPERTY() TArray<FShot> Cases;
	UPROPERTY() TArray<FBeam> Beams;
	UPROPERTY() TMap<int32, FBurn> Burns;
	FLinearColor Dust = FLinearColor(0.5f, 0.3f, 0.2f);
	/** One of each thing that comes only later, a speck in the corner before the game, so that its programs are made. */
	UPROPERTY() FShot Early;
	UPROPERTY() TArray<TObjectPtr<UStaticMeshComponent>> Specks;
	TMap<FString, FShape> Shapes;
	TMap<FString, FString> Kinds;
	TArray<FPiece> Pieces;
	FVector2D Sun = FVector2D(600, 520);

	UPROPERTY() TArray<TObjectPtr<UDynamicMeshComponent>> Ground;
	UPROPERTY() TObjectPtr<UDynamicMeshComponent> Hills;
	UPROPERTY() TArray<FBlast> Blasts;
	/** The simulated smoke, and how long each has been: it is simulated, and paid for, until it is taken away. */
	UPROPERTY() TArray<TObjectPtr<UNiagaraComponent>> Smokes;
	TArray<float> SmokeAges;
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> Dirt;
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> Sky;
	UPROPERTY() TObjectPtr<UStaticMesh> Cube;
	UPROPERTY() TObjectPtr<UStaticMesh> Ball;
	UPROPERTY() TObjectPtr<UStaticMesh> Tube;
	UPROPERTY() TObjectPtr<UStaticMesh> Cone;
	UPROPERTY() TObjectPtr<UStaticMesh> Pane;
	UPROPERTY() TObjectPtr<UInstancedStaticMeshComponent> Sparks;
	UPROPERTY() TObjectPtr<UInstancedStaticMeshComponent> Stones;
	UPROPERTY() TObjectPtr<UNiagaraSystem> Gas;

	TArray<FVector4f> Marks;
	int32 NextMark = 0;

	/** The pictures and the measures that are asked for on the command line. */
	FString Pictures;
	TArray<float> Times, Parts;
	int32 NextTime = 0, NextPart = 0;
	float Profile = -1;
	struct FMeasure { int32 Frames = 0; double Chip = 0, WorstChip = 0, Game = 0, Render = 0, WorstFrame = 0, WorstLand = 0; } Now;

	void Connect();
	void Receive(const FString& Text);
	void StartField(const FJsonObject& Field);
	void TellTanks(const TArray<TSharedPtr<class FJsonValue>>& Told);
	void Explode(FVector2D At, float Radius, const FString& Weapon = TEXT("nuke"), int32 Part = -1);
	void Burn(int32 Id, int32 X, const TArray<TSharedPtr<class FJsonValue>>& Depths);
	void ShowBurns(float Delta);
	void ShowLand();
	void ShowTanks(float Delta);
	void ReadShapes();
	void TellShots(const TArray<TSharedPtr<class FJsonValue>>& Told);
	void ShowShots(float Delta);
	void ShowShape(FShot& Shot, const FShape& Shape, FVector2D At, float Angle, float Size);
	void Drop(FShot& Shot);
	void ShowBeams(float Delta);
	void Strike(FTank& Tank, FVector2D At, float Key);
	void ShowBlasts(float Delta);
	void ShowPieces(float Delta);
	void Take(float Delta);
	void MakeTank(int32 Id, FTank& Tank);
	UStaticMeshComponent* Part(USceneComponent* To, UStaticMesh* Mesh, UMaterialInterface* Paint, FVector At, FVector Size, FRotator Turn = FRotator::ZeroRotator);
	UMaterialInstanceDynamic* Painted(const TCHAR* Name, FLinearColor Color, float Metal = 0.35f, float Rough = 0.42f);
};
