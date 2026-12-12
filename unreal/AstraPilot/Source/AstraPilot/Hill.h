#pragma once

#include "CoreMinimal.h"

// Positions in the simulation are the browser game's (x, z) in metres.
// The Unreal axes in centimetres are (-z, x, height) * 100.
namespace Hill
{
    constexpr double Rows[] = {-300, -285, -250, -230, -190, -170, -130, -110,
                               -70, -50, -10, 10, 50, 70, 110, 130, 170};
    constexpr double Elevations[] = {0, 0, 1.5, 2, 7, 8, 15, 16, 25, 26, 37,
                                     38, 49.9, 53.78, 51.42, 49, 42};
    constexpr double Columns[] = {-120, -60, 0, 60, 120};
    constexpr double Ridge[] = {.88, .98, 1, .94, .8};

    // Match the eight-metre parabolic transitions in src/street-surface.js.
    template <SIZE_T N>
    inline double Profile(double V, const double (&Axis)[N], const double (&Values)[N])
    {
        SIZE_T I = 0;
        while (I < N - 2 && V > Axis[I + 1]) ++I;
        const auto Slope = [&](SIZE_T J) { return (Values[J + 1] - Values[J]) / (Axis[J + 1] - Axis[J]); };
        double H = Values[I] + Slope(I) * (V - Axis[I]);
        const SIZE_T K = V - Axis[I] < 8 ? I : I + 1;
        if (K > 0 && K < N - 1 && Axis[K] != -285)
        {
            const double D = FMath::Max(0., 8 - FMath::Abs(V - Axis[K]));
            H += (Slope(K) - Slope(K - 1)) * D * D / 32;
        }
        return H;
    }

    inline double Height(double X, double Z)
    {
        return Z <= -285 ? 0 : Profile(Z, Rows, Elevations) * Profile(X, Columns, Ridge);
    }

    inline double Block(double Value)
    {
        return 60 * FMath::FloorToDouble(Value / 60) + 30;
    }

    inline bool Garden(double Z) { return Z == -30 || Z == -90; }

    inline double Ground(FVector2D P)
    {
        if (P.Y <= -286) return .15;
        const bool bCurb = FMath::Abs(P.X - Block(P.X)) <= 22 && FMath::Abs(P.Y - Block(P.Y)) <= 22;
        return Height(P.X, P.Y) + (bCurb ? .15 : 0);
    }

    inline bool Wall(FVector2D P, double Radius)
    {
        if (FMath::Abs(P.X) > 68 - Radius || P.Y > 128 - Radius) return true;
        if (P.Y < -286)
            return Radius > 1 || P.Y < -369 + Radius || (P.Y < -297.5 + Radius && FMath::Abs(P.X) > 6.1 - Radius);
        const double Z = Block(P.Y);
        if (Z == -270 && P.Y < -275.2 - Radius) return false;
        return !Garden(Z) && FMath::Abs(P.X - Block(P.X)) < 16 + Radius && FMath::Abs(P.Y - Z) < 16 + Radius;
    }

    inline FVector At(FVector2D P, double H) { return FVector(-P.Y, P.X, H) * 100; }
    inline FVector2D Forward(double Yaw) { return {FMath::Sin(Yaw), -FMath::Cos(Yaw)}; }
    inline FVector2D Right(double Yaw) { return {FMath::Cos(Yaw), FMath::Sin(Yaw)}; }
}
