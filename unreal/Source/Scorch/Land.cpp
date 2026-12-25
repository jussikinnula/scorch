#include "Land.h"

#include "Async/ParallelFor.h"
#include "Math/UnrealMathUtility.h"

using namespace UE::Geometry;

TArray<int32> FTerrain::Cut(const TArray<int32>& Column, int32 From, int32 To)
{
	TArray<int32> Left;
	for (int32 i = 0; i + 1 < Column.Num(); i += 2)
	{
		if (Column[i] < From)
		{
			Left.Append({ Column[i], FMath::Min(Column[i + 1], From) });
		}
		if (Column[i + 1] > To)
		{
			Left.Append({ FMath::Max(Column[i], To), Column[i + 1] });
		}
	}
	return Left;
}

void FTerrain::Carve(int32 X, int32 Y, int32 R)
{
	for (int32 Column = FMath::Max(0, X - R); Column < FMath::Min(Columns.Num(), X + R + 1); Column++)
	{
		const int32 Half = FMath::FloorToInt(FMath::Sqrt(double(R * R - (Column - X) * (Column - X))));
		Columns[Column] = Cut(Columns[Column], Y - Half, Y + Half + 1);
	}
}

void FTerrain::Settle()
{
	Falling.Reset();
	for (int32 X = 0; X < Columns.Num(); X++)
	{
		TArray<FRun> Runs;
		int32 Lands = Height;
		for (int32 i = Columns[X].Num() - 2; i >= 0; i -= 2)
		{
			Lands -= Columns[X][i + 1] - Columns[X][i];
			Runs.Insert({ Columns[X][i], Columns[X][i + 1], Lands - Columns[X][i] }, 0);
		}
		if (Runs.Num() && Runs[0].Falls > 0)
		{
			Falling.Add(X, Runs);
			Columns[X] = { Lands, Height };
		}
	}
}

namespace
{
	/** Ridges, from -1 to 1. */
	float Ridged(float X, float Y)
	{
		float Sum = 0, All = 0, Much = 1, Often = 0.0021f;
		for (int32 i = 0; i < 4; i++)
		{
			Sum += (1 - 2 * FMath::Abs(FMath::PerlinNoise2D(FVector2D(X, Y) * Often + i * 17.3))) * Much;
			All += Much;
			Much *= 0.38f;
			Often *= 2;
		}
		return Sum / All;
	}

	/** The mean of each place and those beside it. */
	TArray<float> Worn(const TArray<float>& Land, int32 Reach)
	{
		if (Reach < 1) { return Land; }
		const int32 Last = Land.Num() - 1;
		TArray<float> Made;
		Made.SetNum(Land.Num());
		double Sum = 0;
		for (int32 X = -Reach; X <= Reach; X++) { Sum += Land[FMath::Clamp(X, 0, Last)]; }
		for (int32 X = 0; X <= Last; X++)
		{
			Made[X] = Sum / (2 * Reach + 1);
			Sum += Land[FMath::Min(X + Reach + 1, Last)] - Land[FMath::Max(X - Reach, 0)];
		}
		return Made;
	}
}

/**
 * How high the land is so far behind the plane of play, with so many columns more at each side. It goes on from the ground
 * there, but the further it is the more it is a land of its own: cliffs wear down to slopes, and ridges rise from it.
 */
TArray<float> FLand::LandAt(float Behind, int32 Side) const
{
	const int32 Width = Wide + 2 * Side;
	TArray<float> Land;
	Land.SetNum(Width);
	for (int32 X = 0; X < Width; X++) { Land[X] = Level[FMath::Clamp(X - Side, 0, Level.Num() - 1)]; }
	if (Behind < 0)
	{
		// In front it slopes down to the eye and is narrower than in the plane of play, which it must not hide
		const int32 Reach = FMath::CeilToInt(-Behind * 0.45f);
		TArray<float> Lower = Land;
		for (int32 X = 0; X < Width; X++)
		{
			for (int32 Step = -Reach; Step <= Reach; Step += 3) { Lower[X] = FMath::Max(Lower[X], Land[FMath::Clamp(X + Step, 0, Width - 1)]); }
			Lower[X] = FMath::Min(Lower[X] - Behind * (0.10f + 0.10f * Ridged((X - Side) * 2.5f + Shift, Behind)), 720.f);
		}
		return Lower;
	}
	for (int32 i = 0; i < 3; i++) { Land = Worn(Land, int32(Behind * 0.22f)); }
	const float High2 = 0.36f * FMath::Clamp(Behind - 18, 0.f, 300.f), Own = FMath::SmoothStep(40.f, 900.f, Behind);
	// The eye is high, and would see level ground rise to the horizon: so the land goes down, and the sky stays open
	const float Lowest = 40 + (720 * 0.98f - 40) * (1500 + Behind) / 1500;
	for (int32 X = 0; X < Width; X++)
	{
		Land[X] = FMath::Max(FMath::Lerp(Land[X], Lowest, Own) - Ridged(X - Side + Shift, Behind * 1.25f) * High2, 40.f);
	}
	return Land;
}

void FLand::Start(const FTerrain& Front, int32 Seed)
{
	Level.Reset();
	for (int32 X = 0; X < Front.Columns.Num(); X++) { Level.Add(Front.Top(X)); }
	Shift = Seed & 0xfff;
	Planes.Reset();
	Planes.SetNum(Slices);
	ParallelFor(Slices, [&](int32 i)
	{
		const TArray<float> Land = LandAt(DeepOf(i), Beside);
		for (int32 X = 0; X < Land.Num(); X++)
		{
			TArray<int32> Column = Front.Columns[FMath::Clamp(X - Beside, 0, Front.Columns.Num() - 1)];
			const int32 Top = FMath::RoundToInt(Land[X]);
			if (i != InFront)
			{
				if (Column.Num()) { Column[0] = FMath::Clamp(Top, 0, Column[1] - 1); }
				else if (i > InFront && Top < 718) { Column = { Top, 720 }; }
			}
			Planes[i].Columns.Add(MoveTemp(Column));
		}
	});
	Density.Init(-12, NX * NY * NZ);
	Changed.Init(true, Pieces);
	Down = 0;
}

FDynamicMesh3 FLand::Beyond() const
{
	constexpr int32 Rows = 48, Step = 10, Side = 900;
	FDynamicMesh3 Mesh;
	Mesh.EnableVertexNormals(FVector3f::UpVector);
	const int32 Count = (Wide + 2 * Side) / Step;
	TArray<TArray<float>> Lands;
	TArray<float> Far;
	for (int32 Row = 0; Row < Rows; Row++)
	{
		Far.Add(FMath::Lerp(DeepOf(Slices - 1) - 3.f, 1500.f, FMath::Pow(Row / (Rows - 1.f), 1.6f)));
		Lands.Add(LandAt(Far[Row], Side));
	}
	for (int32 Row = 0; Row < Rows; Row++)
	{
		for (int32 i = 0; i < Count; i++)
		{
			const int32 X = i * Step, Up = FMath::Max(0, Row - 1), Next = FMath::Min(Rows - 1, Row + 1);
			const float Along = (Lands[Row][FMath::Min(X + Step, Wide + 2 * Side - 1)] - Lands[Row][FMath::Max(X - Step, 0)]) / (2 * Step);
			const float Back = (Lands[Next][X] - Lands[Up][X]) / (Far[Next] - Far[Up]);
			FVertexInfo Vertex(FVector3d(Far[Row], X - Side - 640, 720 - Lands[Row][X]) * 10);
			Vertex.bHaveN = true;
			Vertex.Normal = FVector3f(Back, Along, 1).GetSafeNormal();
			Mesh.AppendVertex(Vertex);
			if (Row > 0 && i > 0)
			{
				const int32 A = (Row - 1) * Count + i - 1, B = A + 1, C = A + Count, D = C + 1;
				Mesh.AppendTriangle(A, C, B);
				Mesh.AppendTriangle(B, C, D);
			}
		}
	}
	if (Mesh.GetTriNormal(0).Z < 0) { Mesh.ReverseOrientation(false); }
	return Mesh;
}

void FLand::Touch(int32 From, int32 To)
{
	for (int32 i = 0; i < Pieces; i++)
	{
		const int32 Left = i * PieceCells * Cell - Beside;
		// A piece shares the edge of the next one, and the first and the last go on past the sides
		Changed[i] |= (i == Pieces - 1 || From <= Left + PieceCells * Cell + 2 * Cell) && (i == 0 || To >= Left - 2 * Cell);
	}
}

void FLand::Carve(int32 X, int32 Y, int32 R)
{
	for (int32 i = 0; i < Slices; i++)
	{
		const int32 Far = DeepOf(i);
		if (Far < 0)
		{
			// A little more than in the plane of play, whose edge is to be seen
			Planes[i].Carve(X + Beside, Y, R - Far / 15);
		}
		else if (Far < R)
		{
			Planes[i].Carve(X + Beside, Y, FMath::FloorToInt(FMath::Sqrt(double(R * R - Far * Far))));
		}
	}
	Slide();
	Touch(X - R - 170, X + R + 170);
}

/** Behind a crater the ground slides until it is not steep, so that nothing there is taken for the ground that is played on. */
void FLand::Slide()
{
	TArray<float> Ahead;
	const FTerrain& Play = Planes[InFront];
	for (int32 X = 0; X < Play.Columns.Num(); X++)
	{
		int32 Top = Play.Height;
		const TArray<int32>& Column = Play.Columns[X];
		for (int32 i = 0; i + 1 < Column.Num(); i += 2)
		{
			// A thin sliver that hangs over a crater until it falls does not count
			if (Column[i + 1] - Column[i] >= 12)
			{
				Top = Column[i];
				break;
			}
		}
		Ahead.Add(Top <= Level[FMath::Clamp(X - Beside, 0, Level.Num() - 1)] ? 0 : Top);
	}
	for (int32 X = 1; X < Ahead.Num(); X++)
	{
		Ahead[X] = FMath::Max(Ahead[X], Ahead[X - 1] - 1);
	}
	for (int32 X = Ahead.Num() - 2; X >= 0; X--)
	{
		Ahead[X] = FMath::Max(Ahead[X], Ahead[X + 1] - 1);
	}
	for (int32 i = InFront + 1; i < Slices; i++)
	{
		for (int32 X = 0; X < Ahead.Num(); X++)
		{
			const int32 Limit = FMath::FloorToInt(Ahead[X] - 14 - 0.45f * DeepOf(i));
			if (Planes[i].Top(X) < Limit && !Planes[i].Falling.Contains(X))
			{
				Planes[i].Columns[X] = FTerrain::Cut(Planes[i].Columns[X], 0, Limit);
			}
		}
	}
}

void FLand::Settle()
{
	int32 From = MAX_int32, To = -1;
	for (FTerrain& Plane : Planes)
	{
		Plane.Settle();
		for (const auto& Each : Plane.Falling)
		{
			From = FMath::Min(From, Each.Key);
			To = FMath::Max(To, Each.Key);
		}
	}
	Slide();
	Down = 0;
	if (To >= 0)
	{
		Touch(From - Beside - 170, To - Beside + 170);
	}
}

bool FLand::Fall(float Seconds)
{
	const int32 Now = FMath::FloorToInt(450 * Seconds * Seconds);
	int32 Furthest = 0, From = MAX_int32, To = -1;
	for (const FTerrain& Plane : Planes)
	{
		for (const auto& Each : Plane.Falling)
		{
			Furthest = FMath::Max(Furthest, Each.Value[0].Falls);
			From = FMath::Min(From, Each.Key);
			To = FMath::Max(To, Each.Key);
		}
	}
	if (To < 0)
	{
		return false;
	}
	if (Now != Down)
	{
		Touch(From - Beside, To - Beside);
	}
	Down = Now;
	if (Now >= Furthest)
	{
		for (FTerrain& Plane : Planes)
		{
			Plane.Falling.Reset();
		}
		return false;
	}
	return true;
}

/** How far each place of a piece is inside the dirt, in pixels and no more than 12, or outside it when less than nothing. */
void FLand::Measure(int32 Piece)
{
	const int32 From = Piece == 0 ? 0 : Piece * PieceCells + 1, To = Piece == Pieces - 1 ? NX : (Piece + 1) * PieceCells + 1;
	for (int32 Slice = 0; Slice < Slices; Slice++)
	{
		const FTerrain& Plane = Planes[Slice];
		for (int32 X = From; X < To; X++)
		{
			float Sums[NY] = {};
			for (int32 Step = -2; Step <= 2; Step++)
			{
				const int32 Column = FMath::Clamp((X - 1) * Cell + Step, 0, Plane.Columns.Num() - 1);
				float Tops[8], Bottoms[8];
				int32 Count = 0;
				if (const TArray<FTerrain::FRun>* Runs = Plane.Falling.Find(Column))
				{
					for (const FTerrain::FRun& Run : *Runs)
					{
						const int32 Moved = FMath::Min(Run.Falls, Down);
						if (Count < 8) { Tops[Count] = Run.Top + Moved; Bottoms[Count++] = Run.Bottom + Moved; }
					}
				}
				else
				{
					const TArray<int32>& Runs2 = Plane.Columns[Column];
					for (int32 i = 0; i + 1 < Runs2.Num() && Count < 8; i += 2) { Tops[Count] = Runs2[i]; Bottoms[Count++] = Runs2[i + 1]; }
				}
				for (int32 Y = 0; Y < NY; Y++)
				{
					const float Here = Y * Cell;
					float Inside = -12;
					for (int32 i = 0; i < Count; i++)
					{
						const float Under = Bottoms[i] >= Plane.Height ? 12 : Bottoms[i] - Here;
						Inside = FMath::Max(Inside, FMath::Min(Here - Tops[i], Under));
					}
					Sums[Y] += FMath::Min(Inside, 12.f);
				}
			}
			for (int32 Y = 0; Y < NY; Y++)
			{
				const float Value = Sums[Y] / 5;
				// Never quite nothing, so that a place is either inside or outside
				At(X, Y, Slice + 1) = FMath::Abs(Value) < 0.01f ? 0.01f : Value;
			}
		}
	}
}

/** A surface net: a corner in each cell that the surface goes through, and a face over each edge that it cuts. */
FDynamicMesh3 FLand::Surface(int32 Piece) const
{
	FDynamicMesh3 Mesh;
	Mesh.EnableVertexNormals(FVector3f::UpVector);
	const int32 From = Piece * PieceCells + 1, To = From + PieceCells;
	const int32 W = PieceCells + 2;
	TArray<int32> Made;
	Made.Init(-1, W * NY * NZ);
	auto Index = [&](int32 X, int32 Y, int32 Z) { return ((Z * NY + Y) * W) + X - From + 1; };

	for (int32 Z = 0; Z + 1 < NZ; Z++)
	{
		for (int32 Y = 0; Y + 1 < NY; Y++)
		{
			for (int32 X = From - 1; X < To + 1; X++)
			{
				if (X + 1 >= NX) { continue; }
				float D[8];
				int32 Solid = 0;
				for (int32 i = 0; i < 8; i++)
				{
					D[i] = At(X + (i & 1), Y + ((i >> 1) & 1), Z + (i >> 2));
					Solid += D[i] > 0;
				}
				if (Solid == 0 || Solid == 8) { continue; }
				FVector3f Sum = FVector3f::ZeroVector, Flat = FVector3f::ZeroVector;
				int32 Count = 0, FlatCount = 0;
				// The outermost layers lie flat on the front and the back of the land
				const int32 Layer = Z == 0 ? 1 : 0;
				for (int32 i = 0; i < 8; i++)
				{
					for (int32 Axis = 0; Axis < 3; Axis++)
					{
						const int32 k = i | (1 << Axis);
						if (k == i || (D[i] > 0) == (D[k] > 0)) { continue; }
						FVector3f P(float(i & 1), float((i >> 1) & 1), float(i >> 2));
						P[Axis] = D[i] / (D[i] - D[k]);
						Sum += P;
						Count++;
						if (Axis != 2 && (i >> 2) == Layer) { Flat += P; FlatCount++; }
					}
				}
				FVector3f P = Sum / Count;
				float Deep = DeepOf(0) + (Z - 1 + P.Z) * Apart;
				if (Z == 0 || Z == NZ - 2)
				{
					P = FlatCount ? Flat / FlatCount : FVector3f(0.5f, 0.5f, 0);
					Deep = Z == 0 ? DeepOf(0) : DeepOf(Slices - 1);
				}
				auto Slope = [&](int32 a, int32 b, int32 c, int32 d, int32 e, int32 f, int32 g, int32 h)
					{ return (D[b] + D[d] + D[f] + D[h] - D[a] - D[c] - D[e] - D[g]) / 4; };
				// Out of the dirt, where there is less of it. In the world x is away from the eye, and y of the field is down
				const FVector3f Out(-Slope(0, 4, 1, 5, 2, 6, 3, 7) / Apart, -Slope(0, 1, 2, 3, 4, 5, 6, 7) / Cell, Slope(0, 2, 1, 3, 4, 6, 5, 7) / Cell);
				FVertexInfo Vertex(FVector3d(Deep, (X - 1 + P.X) * Cell - Beside - 640, 720 - (Y + P.Y) * Cell) * 10);
				Vertex.bHaveN = true;
				Vertex.Normal = Out.GetSafeNormal();
				Made[Index(X, Y, Z)] = Mesh.AppendVertex(Vertex);
			}
		}
	}
	auto Face = [&](int32 A, int32 B, int32 C, int32 E, bool Turn)
	{
		if (A < 0 || B < 0 || C < 0 || E < 0) { return; }
		if (Turn) { Swap(B, E); }
		Mesh.AppendTriangle(A, B, C);
		Mesh.AppendTriangle(A, C, E);
	};
	for (int32 Z = 0; Z < NZ; Z++)
	{
		for (int32 Y = 0; Y < NY; Y++)
		{
			for (int32 X = From; X < To; X++)
			{
				const bool Here = At(X, Y, Z) > 0;
				if (Y > 0 && Z > 0 && X + 1 < NX && Here != (At(X + 1, Y, Z) > 0))
				{
					Face(Made[Index(X, Y - 1, Z - 1)], Made[Index(X, Y, Z - 1)], Made[Index(X, Y, Z)], Made[Index(X, Y - 1, Z)], !Here);
				}
				if (Y + 1 < NY && Z > 0 && Here != (At(X, Y + 1, Z) > 0))
				{
					Face(Made[Index(X - 1, Y, Z - 1)], Made[Index(X - 1, Y, Z)], Made[Index(X, Y, Z)], Made[Index(X, Y, Z - 1)], !Here);
				}
				if (Y > 0 && Z + 1 < NZ && Here != (At(X, Y, Z + 1) > 0))
				{
					Face(Made[Index(X - 1, Y - 1, Z)], Made[Index(X, Y - 1, Z)], Made[Index(X, Y, Z)], Made[Index(X - 1, Y, Z)], !Here);
				}
			}
		}
	}
	return Mesh;
}

void FLand::Remake(TFunctionRef<void(int32, FDynamicMesh3&&)> Take)
{
	TArray<int32> These;
	for (int32 i = 0; i < Pieces; i++)
	{
		if (Changed[i]) { These.Add(i); }
		Changed[i] = false;
	}
	if (These.IsEmpty()) { return; }
	const double Start = FPlatformTime::Seconds();
	ParallelFor(These.Num(), [&](int32 i) { Measure(These[i]); });
	TArray<FDynamicMesh3> Made;
	Made.SetNum(These.Num());
	ParallelFor(These.Num(), [&](int32 i) { Made[i] = Surface(These[i]); });
	Triangles = 0;
	for (int32 i = 0; i < These.Num(); i++)
	{
		Triangles += Made[i].TriangleCount();
		Take(These[i], MoveTemp(Made[i]));
	}
	Remade = These.Num();
	Took = (FPlatformTime::Seconds() - Start) * 1000;
}
