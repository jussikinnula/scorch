#pragma once

#include "CoreMinimal.h"
#include "DynamicMesh/DynamicMesh3.h"

/** The dirt of a plane, as in shared/sim/terrain.ts and godot/terrain.gd: column by column, pairs of y from the top down. */
struct FTerrain
{
	struct FRun { int32 Top, Bottom, Falls; };

	int32 Height = 720;
	TArray<TArray<int32>> Columns;
	/** The dirt that hung over nothing when it was let fall, by the column. */
	TMap<int32, TArray<FRun>> Falling;

	void Carve(int32 X, int32 Y, int32 R);
	void Settle();
	int32 Top(int32 X) const { return Columns[X].Num() ? Columns[X][0] : Height; }
	static TArray<int32> Cut(const TArray<int32>& Column, int32 From, int32 To);
};

/**
 * The land with a depth: the plane of play, and slices in front of it and behind it, as in godot/depth/body.gd. An
 * explosion is a ball, and digs a smaller circle the further behind a slice is; in front all is dug through to the eye. A surface is laid over all of them, in pieces from side to
 * side, so that only those that change are made again.
 */
class FLand
{
public:
	static constexpr int32 InFront = 6, Slices = InFront + 1 + 25, Apart = 10, Cell = 5, Beside = 160, Wide = 1280, High = 740;
	static constexpr int32 PieceCells = 32, Pieces = (Wide + 2 * Beside) / (Cell * PieceCells);

	TArray<FTerrain> Planes;

	/** How far behind the plane of play a slice is, in pixels, or in front of it when less than nothing. */
	static constexpr int32 DeepOf(int32 Slice) { return (Slice - InFront) * Apart; }

	void Start(const FTerrain& Front, int32 Seed);
	/** The land behind the last slice, that is only seen and not dug. */
	UE::Geometry::FDynamicMesh3 Beyond() const;
	void Carve(int32 X, int32 Y, int32 R);
	void Settle();
	/** Lets the dirt fall on. Whether some still does. */
	bool Fall(float Seconds);
	/** Makes the pieces that have changed again: called with each piece and its surface. */
	void Remake(TFunctionRef<void(int32, UE::Geometry::FDynamicMesh3&&)> Take);
	/** How long the last remake took, in milliseconds, and how many pieces and triangles it had. */
	double Took = 0;
	int32 Remade = 0, Triangles = 0;

private:
	static constexpr int32 NX = (Wide + 2 * Beside) / Cell + 3, NY = High / Cell + 1, NZ = Slices + 2;
	TArray<float> Level;
	float Shift = 0;
	TArray<float> Density;
	TArray<bool> Changed;
	int32 Down = 0;

	TArray<float> LandAt(float Behind, int32 Side) const;
	void Touch(int32 From, int32 To);
	void Slide();
	void Measure(int32 Piece);
	UE::Geometry::FDynamicMesh3 Surface(int32 Piece) const;
	float& At(int32 X, int32 Y, int32 Z) { return Density[(Z * NY + Y) * NX + X]; }
	float At(int32 X, int32 Y, int32 Z) const { return Density[(Z * NY + Y) * NX + X]; }
};
