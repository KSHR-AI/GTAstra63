#include "AstraPilot.h"
#include "Hill.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "ProceduralMeshComponent.h"
#include <cstdio>

namespace Exchange
{
    // Wire format emitted by tools/ue-art.mjs. Positions are millimetres in
    // Unreal axes. Normals are signed normalized bytes, colors are linear.
    struct FPackedVertex
    {
        int16 X, Y, Z;
        int8 Nx, Ny, Nz;
        uint8 R, G, B;
        int16 U, V;
    };
    static_assert(sizeof(FPackedVertex) == 16);
    struct FSection
    {
        int32 FirstVertex, VertexCount, FirstIndex, IndexCount, RGB, Roughness;
    };
    struct FPart
    {
        int16 X, Y, Z;
        double Qx, Qy, Qz, Qw;
        int32 First, Count;
    };

    #include "ArtData.inl"
}

void AAstraPilotPawn::MakeArt()
{
    TMap<int32, UMaterialInstanceDynamic*> Materials;
    int32 Triangles = 0;
    auto Add = [&](USceneComponent* Parent, const Exchange::FPart& Part)
    {
        auto* Mesh = NewObject<UProceduralMeshComponent>(this);
        Mesh->SetupAttachment(Parent);
        Mesh->SetRelativeLocationAndRotation(FVector(Part.X, Part.Y, Part.Z) * .1,
            FQuat(Part.Qx, Part.Qy, Part.Qz, Part.Qw));
        Mesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        Mesh->SetCanEverAffectNavigation(false);
        for (int32 Slot = 0; Slot < Part.Count; ++Slot)
        {
            const auto& Section = Exchange::Sections[Part.First + Slot];
            FProcMeshSection Batch;
            Batch.ProcVertexBuffer.Reserve(Section.VertexCount);
            for (int32 I = 0; I < Section.VertexCount; ++I)
            {
                const auto& V = Exchange::Vertices[Section.FirstVertex + I];
                FProcMeshVertex& Point = Batch.ProcVertexBuffer.AddDefaulted_GetRef();
                Point.Position = FVector(V.X, V.Y, V.Z) * .1;
                Point.Normal = FVector(V.Nx, V.Ny, V.Nz).GetSafeNormal();
                FVector Binormal;
                Point.Normal.FindBestAxisVectors(Point.Tangent.TangentX, Binormal);
                Point.Color = FColor(V.R, V.G, V.B);
                Point.UV0 = FVector2D(V.U, V.V) / 4096.;
                Batch.SectionLocalBox += Point.Position;
            }
            Batch.ProcIndexBuffer.Reserve(Section.IndexCount);
            for (int32 I = 0; I < Section.IndexCount; ++I)
                Batch.ProcIndexBuffer.Add(Exchange::Indices[Section.FirstIndex + I]);
            Triangles += Section.IndexCount / 3;
            Mesh->SetProcMeshSection(Slot, Batch);

            if (Section.RGB < 0)
            {
                Mesh->SetMaterial(Slot, VertexPaint);
                continue;
            }
            // Each car triangle has one color. Group by tint and roughness,
            // sharing the same lit finish across panels and wheel instances.
            auto& Finish = Materials.FindOrAdd(Section.RGB | (Section.Roughness << 24));
            if (!Finish)
            {
                Finish = UMaterialInstanceDynamic::Create(Paint, this);
                const int32 C = Section.RGB;
                Finish->SetVectorParameterValue(TEXT("Color"),
                    FLinearColor::FromSRGBColor(FColor(C >> 16, (C >> 8) & 255, C & 255)));
                Finish->SetScalarParameterValue(TEXT("Roughness"), Section.Roughness / 255.f);
                if (C == 0xb00f0b) BrakeFinish = Finish;
            }
            Mesh->SetMaterial(Slot, Finish);
        }
        Mesh->RegisterComponent();
        return Mesh;
    };

    Add(Coupe, Exchange::Cabin);
    Doors.Add(Add(Coupe, Exchange::Left_door));
    Doors.Add(Add(Coupe, Exchange::Right_door));
    SteeringWheel = Add(Coupe, Exchange::Steering_wheel);
    SteeringBase = SteeringWheel->GetRelativeRotation().Quaternion();
    for (const auto& Part : {Exchange::Wheel_FL, Exchange::Wheel_FR, Exchange::Wheel_RL, Exchange::Wheel_RR})
    {
        auto* Wheel = Add(Coupe, Part);
        Wheels.Add(Wheel);
        WheelBases.Add(Wheel->GetRelativeRotation().Quaternion());
    }
    const int32 CarTriangles = Triangles;

    // Plot (-19.6, 40.4), front facing +Z in browser space. Sample the
    // pavement at the original door (-2.77 m) and bottom step (+5.55 m).
    auto* Plot = NewObject<USceneComponent>(this);
    Plot->SetupAttachment(GetRootComponent());
    Plot->SetRelativeLocation(Hill::At({-19.6, 40.4}, Hill::Height(-22.37, 45.95) + .16));
    Plot->RegisterComponent();
    Add(Plot, Exchange::Shell);
    Add(Plot, Exchange::Trim);
    std::printf("ASTRA ART coupe=%d house825=%d wheels=%d vertexpaint=%d\n",
        CarTriangles, Triangles - CarTriangles, Wheels.Num(), int(VertexPaint != nullptr));
}
