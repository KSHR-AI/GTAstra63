#include "AstraPilot.h"
#include "Hill.h"
#include "Components/DirectionalLightComponent.h"
#include "Components/ExponentialHeightFogComponent.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/SkyLightComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/TextureCube.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Math/RotationMatrix.h"

namespace
{
    constexpr uint32 Asphalt = 0x494850, Sidewalk = 0xbfb3a2, Stripe = 0xf8eee0, Yellow = 0xf3b138;
    constexpr uint32 Glass = 0x324958, Trim = 0xeee0c8, Stone = 0x826f62, Iron = 0x253039;
    constexpr uint32 Gold = 0xf0a222, Rubber = 0x191c23, Alloy = 0xb8c9d1;

    // Only the car and pedestrian need separate moving pieces. Batch the street by paint.
    struct FStreet
    {
        AActor* Owner;
        UStaticMesh* Box;
        UMaterialInterface* Base;
        TMap<uint32, UMaterialInstanceDynamic*> Finishes;
        TMap<uint32, UInstancedStaticMeshComponent*> Batches;

        FStreet(AActor* InOwner, UStaticMesh* Mesh, UMaterialInterface* Material)
            : Owner(InOwner), Box(Mesh), Base(Material) {}

        UMaterialInstanceDynamic* Finish(uint32 Color)
        {
            auto& Material = Finishes.FindOrAdd(Color);
            if (!Material)
            {
                Material = UMaterialInstanceDynamic::Create(Base, Owner);
                const FColor Tint(Color >> 16, (Color >> 8) & 255, Color & 255);
                Material->SetVectorParameterValue(TEXT("Color"), FLinearColor::FromSRGBColor(Tint));
                Material->SetScalarParameterValue(TEXT("Roughness"), Color == Glass || Color == Gold ? .27f : .78f);
            }
            return Material;
        }

        void Instance(uint32 Color, const FTransform& Transform)
        {
            auto& Batch = Batches.FindOrAdd(Color);
            if (!Batch)
            {
                Batch = NewObject<UInstancedStaticMeshComponent>(Owner);
                Batch->SetMobility(EComponentMobility::Movable);
                Batch->SetupAttachment(Owner->GetRootComponent());
                Batch->SetStaticMesh(Box);
                Batch->SetMaterial(0, Finish(Color));
                Batch->SetCollisionEnabled(ECollisionEnabled::NoCollision);
                Batch->SetCanEverAffectNavigation(false);
                Batch->SetCastShadow(Color != Stripe && Color != Yellow && Color != Asphalt);
            }
            Batch->AddInstance(Transform);
        }

        void Block(uint32 Color, double X, double Z, double H, double Width, double Depth, double Tall)
        {
            Instance(Color, FTransform(FQuat::Identity, Hill::At({X, Z}, H), FVector(Depth, Width, Tall)));
        }

        // Split pavement at each change of grade. Fit the top of each box to the road plane.
        void Surface(uint32 Color, double Left, double Right, double Start, double End, double Top)
        {
            for (double Cut : {-60., 0., 60.})
                if (Left < Cut && Right > Cut)
                {
                    Surface(Color, Left, Cut, Start, End, Top);
                    Left = Cut;
                }
            for (double Break : Hill::Rows)
            {
                if (Break + 8 <= Start || Break - 8 >= End) continue;
                for (int32 Offset = -8; Offset <= 8; Offset += 2)
                {
                    const double Cut = Break + Offset;
                    if (Cut <= Start || Cut >= End) continue;
                    Tile(Color, Left, Right, Start, Cut, Top);
                    Start = Cut;
                }
            }
            Tile(Color, Left, Right, Start, End, Top);
        }

        void Tile(uint32 Color, double Left, double Right, double Start, double End, double Top)
        {
            const double X = (Left + Right) / 2, Z = (Start + End) / 2;
            const double Dx = (Hill::Height(Right, Z) - Hill::Height(Left, Z)) / (Right - Left);
            const double Dz = (Hill::Height(X, End) - Hill::Height(X, Start)) / (End - Start);
            const FVector Normal = FVector(Dz, -Dx, 1).GetSafeNormal();
            const FQuat Orientation = FRotationMatrix::MakeFromZX(Normal, FVector(1, 0, -Dz)).ToQuat();
            const double Thickness = Color == Asphalt ? .45 : Color == Sidewalk ? .24 : .018;
            const FVector Center = Hill::At({X, Z}, Hill::Height(X, Z) + Top) - Normal * (50 * Thickness);
            const FVector Size((End - Start) * FMath::Sqrt(1 + Dz * Dz),
                               (Right - Left) * FMath::Sqrt(1 + Dx * Dx), Thickness);
            Instance(Color, FTransform(Orientation, Center, Size));
        }

        void Houses(double Side, double Row, int32 Index)
        {
            const uint32 Paints[] = {0x86aab0, 0xd3a07a, 0xb0b493, 0xd5bc93, 0xaf8892};
            const double X = Side * 30;
            for (int32 I = -1; I <= 1; ++I)
            {
                if (Row == -270 && I < 0) continue;
                const double Z = Row + I * 10.6;
                const double BaseH = Hill::Height(Side * 14, Z) + .15;
                const int32 Variant = (Index + I + 1 + (Side > 0 ? 2 : 0)) % 5;
                const int32 Floors = 2 + Variant % 2;
                const double H = 3.15 * Floors + 1.3;
                Block(Stone, X, Z, BaseH - 1.4, 32, 10.6, 4.8);
                Block(Paints[Variant], X, Z, BaseH + H * .5 + 1, 32, 10.55, H);
                Block(Trim, X, Z, BaseH + H + 1, 32.6, 10.7, .35);
                Block(Iron, X, Z, BaseH + H + 1.24, 32, 10.6, .16);
                Block(Glass, Side * 13.94, Z, BaseH + 1.8, .18, 1.55, 2.55);
                for (double Sign : {-1., 1.})
                {
                    // A pair of projecting sash bays, with sills spanning both panes.
                    const double Bay = Z + 3.1 * Sign;
                    Block(Trim, Side * 13.87, Bay, BaseH + 1 + H / 2, .35, 3.3, H);
                    for (int32 Floor = 0; Floor < Floors; ++Floor)
                    {
                        const double Center = BaseH + 2.65 + 3.15 * Floor;
                        for (double Offset : {-.7, .7})
                            Block(Glass, Side * 13.67, Bay + Offset, Center, .08, 1.22, 2.05);
                        Block(Trim, Side * 13.57, Bay, Center - 1.1, .5, 3.45, .14);
                        Block(Trim, Side * 13.6, Bay, Center + .2, .12, 3.1, .08);
                    }
                }
                if (I != 0)
                {
                    for (int32 J = -4; J <= 4; ++J)
                    {
                        const double Face = Z + 5.32 * I;
                        for (int32 Floor = 0; Floor < Floors; ++Floor)
                            Block(Glass, X + J * 3.4, Face, BaseH + 2.65 + 3.15 * Floor, 1.65, .1, 2);
                    }
                }
            }
        }

        void Build()
        {
            // Short transverse slabs bound error from the ridge's varying cross slope.
            for (int32 X = -68; X < 68; X += 4)
                Surface(Asphalt, X, X + 4, -286, 128, 0);

            for (int32 Z = -270; Z <= 90; Z += 60)
            {
                for (double Side : {-1., 1.})
                {
                    const double X = 30 * Side;
                    const double Near = FMath::Max(-286., Z - 22.);
                    for (int32 K = -22; K < 22; K += 4)
                        Surface(Sidewalk, X + K, X + K + 4, Near, Z + 22, .15);
                    Surface(Stripe, Side * 8.15 - .13, Side * 8.15 + .13, Near, Z + 22, .165);
                    Surface(Yellow, Side * .17 - .06, Side * .17 + .06, Z - 15, Z + 17.5, .026);
                    Surface(Stripe, Side * 5.8 - .05, Side * 5.8 + .05, Z - 15, Z + 17.5, .026);
                    if (Hill::Garden(Z))
                    {
                        for (int32 K = -18; K < 18; K += 3)
                            Surface(0x739355, X + K, X + K + 3, Z - 18, Z + 18, .16);
                        for (int32 K = -18; K < 18; ++K)
                        {
                            const double Path = X + 8 * FMath::Sin((K + .5) * UE_DOUBLE_PI / 9);
                            Surface(0xb36d50, Path - 2, Path + 2, Z + K, Z + K + 1, .19);
                        }
                    }
                    else Houses(Side, Z, (Z + 270) / 60);

                    for (double Sign : {-1., 1.})
                    {
                        const double Line = Z + 30 + Sign * .17;
                        Surface(Yellow, X - 17.5, X + 17.5, Line - .06, Line + .06, .03);
                    }
                    if (Z == 90) continue;
                    const double Cross = Z + 30 + Side * 10;
                    for (int32 K = -6; K <= 6; ++K)
                    {
                        Surface(Stripe, K - .24, K + .24, Cross - 1.3, Cross + 1.3, .032);
                        Surface(Stripe, Side * 10 - 1.3, Side * 10 + 1.3, Z + 30 + K - .24, Z + 30 + K + .24, .032);
                    }
                }
            }

            // Seawall, timber pier, bay and a distant suspension span.
            Block(0x43788b, 0, -650, -1.3, 1800, 730, 1.6);
            Block(Sidewalk, 0, -291.75, -.35, 136, 11.5, 1);
            Block(Stone, 0, -333.25, -.35, 12.2, 71.5, 1);
            for (double Sign : {-1., 1.})
            {
                Block(Iron, Sign * 5, -300, 3, .35, .35, 6);
                for (int32 K = 301; K < 369; K += 4)
                    Block(Stone, Sign * 6, -K, .1, .25, .25, 2.2);
                const double Tower = Sign * 97 - 50;
                for (double Rail : {-1., 1.})
                    Block(0xad4931, Tower + Rail * 6, -584, 45, 3, 10, 92);
                for (int32 H = 28; H < 92; H += 15)
                    Block(0xad4931, Tower, -584, H, 12, 7, 3);
            }
            Block(Trim, 0, -300, 5.6, 10, .35, 1.2);
            Block(0xad4931, -50, -584, 22, 630, 12, 3);
            for (int32 X = -350; X < 250; X += 4)
            {
                const double T = FMath::Abs(X + 50) / 97.;
                const double Cable = T < 1 ? 31 + 56 * T * T : FMath::Max(22., 87 - (T - 1) * 39);
                Block(0xad4931, X, -584, Cable, 4, 1.6, 2.7);
                if (Cable > 24) Block(0xad4931, X, -584, (Cable + 22) / 2, .45, .5, Cable - 22);
            }
            for (const auto& Pair : Batches) Pair.Value->RegisterComponent();
        }
    };
}

void AAstraPilotPawn::MakeScene()
{
    auto* Sun = NewObject<UDirectionalLightComponent>(this);
    Sun->SetMobility(EComponentMobility::Movable);
    Sun->SetWorldRotation(FRotator(-27.5, 135, 0));
    Sun->SetIntensity(4.6f);
    Sun->SetLightColor(FLinearColor(1, .78f, .55f));
    Sun->SetDynamicShadowDistanceMovableLight(7000);
    Sun->SetDynamicShadowCascades(2);
    Sun->RegisterComponent();

    auto* Sky = NewObject<USkyLightComponent>(this);
    Sky->SetMobility(EComponentMobility::Movable);
    Sky->SourceType = SLS_SpecifiedCubemap;
    Sky->Cubemap = Daylight;
    Sky->CubemapResolution = 64;
    Sky->SetIntensity(1.f);
    Sky->RegisterComponent();

    auto* Fog = NewObject<UExponentialHeightFogComponent>(this);
    Fog->SetWorldLocation(FVector(0, 0, 5000));
    Fog->SetFogDensity(.033f);
    Fog->SetStartDistance(1800);
    Fog->SetFogInscatteringColor(FLinearColor(.52f, .7f, .88f));
    Fog->RegisterComponent();

    FStreet Street(this, Cube, Paint);
    Street.Build();

    auto Joint = [this](USceneComponent* Parent, FVector Location)
    {
        auto* Pivot = NewObject<USceneComponent>(this);
        Pivot->SetupAttachment(Parent);
        Pivot->SetRelativeLocation(Location * 100);
        Pivot->RegisterComponent();
        return Pivot;
    };
    auto Part = [this, &Street](USceneComponent* Parent, uint32 Color, FVector Location, FVector Size,
                                 UStaticMesh* Mesh = nullptr, FRotator Angles = FRotator::ZeroRotator)
    {
        auto* Piece = NewObject<UStaticMeshComponent>(this);
        Piece->SetupAttachment(Parent);
        Piece->SetStaticMesh(Mesh ? Mesh : Cube.Get());
        Piece->SetMaterial(0, Street.Finish(Color));
        Piece->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        Piece->SetCanEverAffectNavigation(false);
        Piece->SetRelativeTransform(FTransform(Angles, Location * 100, Size));
        Piece->RegisterComponent();
        return Piece;
    };

    Walker = Joint(GetRootComponent(), FVector::ZeroVector);
    constexpr uint32 Jacket = 0x316779, Denim = 0x253447, Skin = 0xab6846;
    Part(Walker, Jacket, {0, 0, 1.18}, {.32, .49, .69});
    Part(Walker, Skin, {0, 0, 1.65}, {.27, .25, .32}, Sphere);
    Part(Walker, Rubber, {-.03, 0, 1.73}, {.29, .27, .23}, Sphere);
    Part(Walker, Denim, {-.18, 0, 1.24}, {.15, .36, .44});
    Part(Walker, Yellow, {-.26, 0, 1.2}, {.02, .29, .045});
    for (double S : {-1., 1.})
    {
        auto* Leg = Joint(Walker, {0, S * .12, .88});
        auto* Arm = Joint(Walker, {0, S * .3, 1.43});
        Limbs.Add(Leg);
        Limbs.Add(Arm);
        Part(Leg, Denim, {0, 0, -.38}, {.2, .19, .78});
        Part(Leg, Stripe, {.045, 0, -.81}, {.31, .18, .14});
        Part(Arm, Jacket, {0, 0, -.27}, {.17, .15, .65});
        Part(Arm, Skin, {0, 0, -.63}, {.15, .14, .19}, Sphere);
    }

    Coupe = Joint(GetRootComponent(), FVector::ZeroVector);
    Part(Coupe, Rubber, {0, 0, .375}, {4.32, 1.75, .21});
    Part(Coupe, Gold, {0, 0, .61}, {4.42, 1.86, .42});
    Part(Coupe, Gold, {1.47, 0, .83}, {1.43, 1.82, .13}, nullptr, FRotator(-4, 0, 0));
    Part(Coupe, Gold, {-1.84, 0, .83}, {.74, 1.85, .15});
    Part(Coupe, Glass, {-.26, 0, 1.035}, {1.85, 1.63, .51});
    Part(Coupe, Glass, {.72, 0, 1.01}, {.63, 1.61, .22}, nullptr, FRotator(-40, 0, 0));
    Part(Coupe, Glass, {-1.32, 0, 1.055}, {.69, 1.61, .19}, nullptr, FRotator(33, 0, 0));
    Part(Coupe, Gold, {-.285, 0, 1.315}, {1.79, 1.66, .085});
    Part(Coupe, Gold, {-2.13, 0, .98}, {.21, 1.87, .065});
    Part(Coupe, Rubber, {2.218, 0, .55}, {.03, 1.1, .18});
    Part(Coupe, Trim, {-2.225, 0, .58}, {.05, .52, .17});
    for (double S : {-1., 1.})
    {
        Part(Coupe, Gold, {-.32, S * .818, 1.04}, {.075, .052, .5});
        Part(Coupe, Gold, {.56, S * .97, .986}, {.21, .21, .13}, Sphere);
        Part(Coupe, Stripe, {2.21, S * .69, .7}, {.038, .39, .14});
        Part(Coupe, 0x972526, {-2.21, S * .63, .71}, {.04, .53, .145});
        BrakeLights.Add(Part(Coupe, 0xff5b42, {-2.24, S * .63, .71}, {.03, .5, .115}));
        for (double End : {-1., 1.})
        {
            auto* Wheel = Joint(Coupe, {End * 1.34, S * .815, .34});
            if (End > 0) FrontWheels.Add(Wheel);
            Part(Wheel, Rubber, {0, 0, 0}, {.68, .68, .31}, Cylinder, FRotator(0, 0, 90));
            Part(Wheel, Alloy, {0, S * .158, 0}, {.43, .43, .03}, Cylinder, FRotator(0, 0, 90));
            Part(Wheel, Iron, {0, S * .18, 0}, {.19, .19, .03}, Cylinder, FRotator(0, 0, 90));
        }
    }
}
