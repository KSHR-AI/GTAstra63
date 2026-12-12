#include "AstraPilot.h"
#include <cstdio>
#include "Hill.h"
#include "Camera/CameraTypes.h"
#include "Components/AudioComponent.h"
#include "Components/SceneComponent.h"
#include "Engine/Canvas.h"
#include "Engine/StaticMesh.h"
#include "Engine/TextureCube.h"
#include "GameFramework/PlayerController.h"
#include "InputCoreTypes.h"
#include "Materials/MaterialInterface.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Modules/ModuleManager.h"
#include "Sound/SoundWaveProcedural.h"
#include "UObject/ConstructorHelpers.h"

IMPLEMENT_PRIMARY_GAME_MODULE(FDefaultGameModuleImpl, AstraPilot, "AstraPilot");

AAstraPilotMode::AAstraPilotMode()
{
    DefaultPawnClass = AAstraPilotPawn::StaticClass();
    HUDClass = AAstraPilotHUD::StaticClass();
}

AAstraPilotPawn::AAstraPilotPawn()
{
    PrimaryActorTick.bCanEverTick = true;
    SetRootComponent(CreateDefaultSubobject<USceneComponent>(TEXT("Origin")));
    static ConstructorHelpers::FObjectFinder<UStaticMesh> BoxAsset(TEXT("/Engine/BasicShapes/Cube.Cube"));
    static ConstructorHelpers::FObjectFinder<UMaterialInterface> VertexAsset(TEXT("/Engine/EngineDebugMaterials/VertexColorMaterial.VertexColorMaterial"));
    static ConstructorHelpers::FObjectFinder<UStaticMesh> BallAsset(TEXT("/Engine/BasicShapes/Sphere.Sphere"));
    static ConstructorHelpers::FObjectFinder<UMaterialInterface> MaterialAsset(TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"));
    static ConstructorHelpers::FObjectFinder<UTextureCube> SkyAsset(TEXT("/Engine/MapTemplates/Sky/DaylightAmbientCubemap.DaylightAmbientCubemap"));
    Cube = BoxAsset.Object;
    VertexPaint = VertexAsset.Object;
    Sphere = BallAsset.Object;
    Paint = MaterialAsset.Object;
    Daylight = SkyAsset.Object;
    ResetRoute();
}

void AAstraPilotPawn::BeginPlay()
{
    Super::BeginPlay();
    SetActorLocationAndRotation(FVector::ZeroVector, FRotator::ZeroRotator);
    MakeScene();
    Pose();
    // Engine readiness can precede the first playable frame in browser builds.
    // Leave one local marker for the actual pawn and its required resources.
    std::printf("ASTRA SPAWN mesh=%d material=%d daylight=%d limbs=%d\n",
        int(Cube && Sphere), int(Paint != nullptr), int(Daylight != nullptr), Limbs.Num());
}

void AAstraPilotPawn::ResetRoute()
{
    Feet = FVector2D(-1.6, 74);
    Car = FVector2D(1.1, 71.7);
    ViewPitch = .155;
    Range = 4.7;
    CarYaw = BodyYaw = ViewYaw = Speed = Steering = Stride = Swing = LookDelay = Jump = Vertical = 0;
    bDriving = bBraking = false;
    RollAngle = DoorTime = 0;
    TrialFrame = INDEX_NONE;
    TrialTime = ResultTime = 0;
}

bool AAstraPilotPawn::NearCar() const
{
    return (Feet - Car).Size() < 5.2;
}

bool AAstraPilotPawn::ClearOfCar(FVector2D P) const
{
    const FVector2D Axis = Hill::Forward(CarYaw);
    const FVector2D Delta = P - Car;
    return (Delta - Axis * FMath::Clamp(Delta | Axis, -1.25, 1.25)).Size() >= 1.28;
}

void AAstraPilotPawn::Interact()
{
    if (bDriving)
    {
        for (double Side : {-2., 2., 3., -3.})
        {
            const FVector2D Exit = Car + Hill::Right(CarYaw) * Side;
            if (Hill::Wall(Exit, .4)) continue;
            DoorSide = Side < 0 ? 0 : 1;
            DoorTime = .75;
            Feet = Exit;
            BodyYaw = CarYaw;
            bDriving = false;
            Speed = Steering = 0;
            return;
        }
    }
    else if (NearCar())
    {
        DoorSide = ((Feet - Car) | Hill::Right(CarYaw)) < 0 ? 0 : 1;
        DoorTime = .75;
        bDriving = true;
        ViewYaw = CarYaw;
        ViewPitch = .19;
        Jump = Vertical = 0;
    }
}

void AAstraPilotPawn::Tick(float DeltaSeconds)
{
    Super::Tick(DeltaSeconds);
    APlayerController* PC = Cast<APlayerController>(GetController());
    if (!PC) return;

    if (PC->WasInputKeyJustPressed(EKeys::H)) bShowControls = !bShowControls;
    if (PC->WasInputKeyJustPressed(EKeys::B))
    {
        ResetRoute();
        TrialFrame = 0;
        std::printf("ASTRA TRIAL start\n");
    }
    if (PC->WasInputKeyJustPressed(EKeys::R)) ResetRoute();
    if (TrialFrame != INDEX_NONE)
    {
        // Never skip input cues on a slow frame. Limit catch-up after a suspended tab.
        TrialTime += FMath::Min(DeltaSeconds, .15f);
        while (TrialTime >= 1. / 60 && TrialFrame != INDEX_NONE)
        {
            TrialTime -= 1. / 60;
            TrialStep();
        }
        Pose();
        UpdateMotor();
        return;
    }
    ResultTime -= DeltaSeconds;
    if (PC->WasInputKeyJustPressed(EKeys::E)) Interact();
    if (!bDriving && Jump == 0 && PC->WasInputKeyJustPressed(EKeys::SpaceBar)) Vertical = 6;

    const auto Held = [PC](FKey A, FKey B) { return PC->IsInputKeyDown(A) || PC->IsInputKeyDown(B); };
    const int32 Throttle = Held(EKeys::W, EKeys::Up) - Held(EKeys::S, EKeys::Down);
    const int32 Turn = Held(EKeys::D, EKeys::Right) - Held(EKeys::A, EKeys::Left);
    const int32 Look = PC->IsInputKeyDown(EKeys::X) - PC->IsInputKeyDown(EKeys::Z);
    const bool bShift = Held(EKeys::LeftShift, EKeys::RightShift);
    const bool bBrake = PC->IsInputKeyDown(EKeys::SpaceBar);
    if (PC->IsInputKeyDown(EKeys::RightMouseButton))
    {
        double Dx, Dy;
        PC->GetInputMouseDelta(Dx, Dy);
        ViewYaw += Dx * .004;
        ViewPitch = FMath::Clamp(ViewPitch - Dy * .003, -.65, .85);
        LookDelay = 1.2;
    }

    for (double Left = FMath::Min(DeltaSeconds, .12f); Left > 0; )
    {
        const double Dt = FMath::Min(.025, Left);
        Step(Dt, Throttle, Turn, Look, bShift, bBrake);
        Left -= Dt;
    }
    Pose();
    UpdateMotor();
}

void AAstraPilotPawn::TrialStep()
{
    // Zero-based 60 Hz input intervals from src/replay.js. Endpoints are exclusive.
    const int32 I = TrialFrame;
    auto Held = [I](int32 Start, int32 End) { return I >= Start && I < End; };
    if (I == 30 || I == 2430) Interact();
    const bool bPulse = Held(522, 2202) && (I - 522) % 210 < 120;
    const bool bForward = I < 29 || Held(342, 462) || bPulse || Held(2202, 2322) || Held(2550, 3130);
    const bool bBrake = Held(282, 342) || Held(462, 522) || Held(2322, 2430);
    const int32 Turn = (I < 20 || Held(254, 261)) - Held(231, 238);
    const int32 Look = Held(3138, 3224) - Held(3330, 3416);
    Step(1. / 60, bForward - Held(162, 282), Turn, Look, Held(2550, 2994), bBrake);
    if (++TrialFrame == 3600)
    {
        TrialFrame = INDEX_NONE;
        ResultTime = 5;
        const FVector2D End = bDriving ? Car : Feet;
        std::printf("ASTRA TRIAL 3600 steps, coupe Z %.2f, player X %.2f Z %.2f\n", Car.Y, End.X, End.Y);
        TrialResult = FString::Printf(TEXT("60 s    Coupe z %.2f    Player x %.2f  z %.2f    B  Repeat"), Car.Y, End.X, End.Y);
    }
}

void AAstraPilotPawn::UpdateMotor()
{
    if (!bDriving)
    {
        if (Motor && Motor->IsPlaying()) Motor->Stop();
        return;
    }
    if (!Motor)
    {
        // One second of mono PCM. Integer harmonics and a slow idle wobble
        // return to the same phase at the seam, even during pitch changes.
        constexpr int32 Rate = 24000;
        MotorLoop.SetNumUninitialized(Rate);
        for (int32 I = 0; I < Rate; ++I)
        {
            const double T = 2 * UE_DOUBLE_PI * I / Rate;
            const double Phase = 19 * T + .08 * FMath::Sin(3 * T);
            const double Exhaust = FMath::Sin(2 * Phase) + .56 * FMath::Sin(4 * Phase + .3)
                                 + .31 * FMath::Sin(6 * Phase) + .15 * FMath::Sin(9 * Phase);
            MotorLoop[I] = int16(5300 * Exhaust * (1 + .11 * FMath::Sin(Phase)));
        }
        MotorWave = NewObject<USoundWaveProcedural>(this);
        MotorWave->SetSampleRate(Rate);
        MotorWave->NumChannels = 1;
        MotorWave->bLooping = true;
        Motor = NewObject<UAudioComponent>(this);
        Motor->SetAutoActivate(false);
        Motor->bAllowSpatialization = false;
        Motor->SetSound(MotorWave);
        Motor->RegisterComponent();
    }
    // Top up the FIFO on the game thread. Its size stays bounded if audio is suspended.
    const int32 Bytes = MotorLoop.Num() * sizeof(int16);
    if (MotorWave->GetAvailableAudioByteCount() < Bytes / 2)
        MotorWave->QueueAudio(reinterpret_cast<const uint8*>(MotorLoop.GetData()), Bytes);
    const float Load = float(FMath::Abs(Speed) / 39.);
    Motor->SetPitchMultiplier(.9f + 2.5f * Load);
    Motor->SetVolumeMultiplier(.38f + .47f * Load);
    if (!Motor->IsPlaying()) Motor->FadeIn(.08f);
}

void AAstraPilotPawn::Step(double Dt, double Throttle, double Turn, double Look, bool bShift, bool bBrake)
{
    DoorTime = FMath::Max(0., DoorTime - Dt);
    ViewYaw += 2.2 * Look * Dt;
    LookDelay = FMath::Max(0., LookDelay - Dt);
    bBraking = bDriving && (bBrake || Speed * Throttle < 0);
    if (bDriving)
    {
        Speed += Dt * Throttle * (Speed * Throttle < 0 ? 26 : 12);
        Speed = FMath::Clamp(Speed * FMath::Exp(-Dt * (bBrake ? 5. : Throttle != 0 ? .21 : 1.3)), -12., 39.);
        Steering += (Turn - Steering) * (1 - FMath::Exp(-9 * Dt));
        CarYaw += Dt * Steering * FMath::Clamp(Speed / 5, -1., 1.) * (2.1 - FMath::Abs(Speed) * .024);
        if (LookDelay == 0 && Look == 0)
            ViewYaw += FMath::UnwindRadians(CarYaw - ViewYaw) * (1 - FMath::Exp(-6 * Dt));

        const FVector2D Next = Car + Hill::Forward(CarYaw) * (Speed * Dt);
        if (Hill::Wall(Next, 2.2)) Speed *= -.32;
        else
        {
            Car = Next;
            RollAngle = FMath::UnwindRadians(RollAngle - Speed * Dt / .342);
        }
    }
    else
    {
        const FVector2D Motion = Hill::Forward(ViewYaw) * Throttle + Hill::Right(ViewYaw) * Turn;
        const FVector2D Delta = Motion.GetSafeNormal() * (Dt * (bShift ? 9 : 4.8));
        const FVector2D Before = Feet;
        for (int32 I = 0; I < 2; ++I)
        {
            FVector2D Next = Feet;
            Next[I] += Delta[I];
            if (!Hill::Wall(Next, .4) && ClearOfCar(Next)) Feet = Next;
        }
        Vertical -= Dt * 17;
        Jump = FMath::Max(0., Jump + Vertical * Dt);
        if (Jump == 0) Vertical = 0;
        const double Distance = (Feet - Before).Size();
        if (Distance > 0) BodyYaw = FMath::Atan2(Motion.X, -Motion.Y);
        Stride += Distance * (bShift ? 2.4 : 3.4);
        const double Target = Distance > 0 ? FMath::Sin(Stride) * (bShift ? 42 : 29) : 0;
        Swing += (Target - Swing) * (1 - FMath::Exp(-30 * Dt));
    }
    const double DesiredRange = bDriving ? 7.7 + FMath::Abs(Speed) * .038 : 4.7;
    Range += (DesiredRange - Range) * (1 - FMath::Exp(-8 * Dt));
}

void AAstraPilotPawn::Pose()
{
    if (Walker->IsVisible() == bDriving) Walker->SetVisibility(!bDriving, true);
    Walker->SetRelativeLocationAndRotation(Hill::At(Feet, Hill::Ground(Feet) + Jump + .02),
        FRotator(0, FMath::RadiansToDegrees(BodyYaw), 0));
    for (int32 I = 0; I < Limbs.Num(); ++I)
        Limbs[I]->SetRelativeRotation(FRotator((I == 0 || I == 3) ? Swing : -Swing, 0, 0));

    const FVector2D Front = Hill::Forward(CarYaw) * 1.38;
    const FVector2D Side = Hill::Right(CarYaw) * .829;
    const double FL = Hill::Ground(Car + Front - Side), FR = Hill::Ground(Car + Front + Side);
    const double RL = Hill::Ground(Car - Front - Side), RR = Hill::Ground(Car - Front + Side);
    const double Pitch = FMath::Atan2(FL + FR - RL - RR, 5.52);
    const double Roll = FMath::Atan2(FL + RL - FR - RR, 3.316);
    Coupe->SetRelativeLocationAndRotation(Hill::At(Car, (FL + FR + RL + RR) * .25),
        FRotator(FMath::RadiansToDegrees(Pitch), FMath::RadiansToDegrees(CarYaw), FMath::RadiansToDegrees(Roll)));
    for (int32 I = 0; I < Wheels.Num(); ++I)
    {
        const FRotator Motion(FMath::RadiansToDegrees(RollAngle), I < 2 ? 27 * Steering : 0, 0);
        Wheels[I]->SetRelativeRotation(Motion.Quaternion() * WheelBases[I]);
    }
    SteeringWheel->SetRelativeRotation(SteeringBase * FQuat(FVector::ForwardVector, Steering * 1.8));
    for (int32 I = 0; I < Doors.Num(); ++I)
    {
        const double SwingDegrees = (I == 0 ? 55 : -55) * FMath::Sin(UE_DOUBLE_PI * DoorTime / .75);
        Doors[I]->SetRelativeRotation(FRotator(0, I == DoorSide ? SwingDegrees : 0, 0));
    }
    if (BrakeFinish)
        BrakeFinish->SetVectorParameterValue(TEXT("Color"), bBraking ? FLinearColor(3, .08f, .02f) :
            FLinearColor::FromSRGBColor(FColor(176, 15, 11)));
}

void AAstraPilotPawn::CalcCamera(float DeltaTime, FMinimalViewInfo& OutResult)
{
    const FVector2D P = bDriving ? Car : Feet;
    const FVector2D Forward = Hill::Forward(ViewYaw);
    const FVector2D Focus = P + Hill::Right(ViewYaw) * (bDriving ? 0 : .62);
    const double AimHeight = Hill::Ground(P) + (bDriving ? 1.25 : 1.16 + Jump);
    const FVector2D Ahead = P + Forward;
    const double Grade = Hill::Height(P.X, P.Y) - Hill::Height(Ahead.X, Ahead.Y);
    const double Angle = FMath::Clamp(ViewPitch + Grade * (bDriving ? .8 : .4), -.65, .88);
    double Distance = .45;
    for (double D = .45; D <= Range; D += .15)
    {
        const FVector2D Test = Focus - Forward * (D * FMath::Cos(Angle));
        if (Test.Y > -285 && Hill::Wall(Test, .22)) break;
        Distance = D;
    }
    const FVector2D Eye = Focus - Forward * (Distance * FMath::Cos(Angle));
    OutResult.Location = Hill::At(Eye, FMath::Max(AimHeight + Distance * FMath::Sin(Angle), Hill::Ground(Eye) + .45));
    OutResult.Rotation = (Hill::At(Focus, AimHeight) - OutResult.Location).Rotation();
    OutResult.FOV = 91.49f; // 60 degrees vertically at the reference 16:9 aspect.
}

FString AAstraPilotPawn::Prompt() const
{
    if (!bShowControls) return {};
    if (TrialFrame != INDEX_NONE)
        return FString::Printf(TEXT("DRIVE    %02d / 60 s    %s    z %.2f    R  Cancel"), TrialFrame / 60,
                               bDriving ? TEXT("Coupe") : TEXT("On foot"), bDriving ? Car.Y : Feet.Y);
    if (ResultTime > 0) return TrialResult;
    if (bDriving)
        return FString::Printf(TEXT("GOLD COUPE    %d km/h    SPACE  Brake    E  Exit    R  Reset"), FMath::RoundToInt32(FMath::Abs(Speed) * 3.6));
    return NearCar() ? TEXT("RUSSIAN HILL    E  Enter coupe    WASD  Walk    B  60 s drive    R  Reset")
                     : TEXT("ON FOOT    WASD  Walk    SHIFT  Sprint    SPACE  Jump    R  Reset");
}

void AAstraPilotHUD::DrawHUD()
{
    Super::DrawHUD();
    const AAstraPilotPawn* Player = Cast<AAstraPilotPawn>(GetOwningPawn());
    if (!Player || !Canvas) return;
    const FString Line = Player->Prompt();
    if (Line.IsEmpty()) return;
    const float Scale = FMath::Clamp(Canvas->SizeX / 960.f, .75f, 2.f);
    float W, H;
    GetTextSize(Line, W, H, nullptr, Scale);
    const float Bottom = Canvas->SizeY - 18 * Scale;
    DrawRect(FLinearColor(.015f, .025f, .042f, .85f), 18 * Scale, Bottom - H - 16 * Scale, W + 24 * Scale, H + 16 * Scale);
    DrawRect(FLinearColor(1.f, .48f, .04f), 18 * Scale, Bottom - H - 16 * Scale, 3 * Scale, H + 16 * Scale);
    DrawText(Line, FLinearColor::White, 30 * Scale, Bottom - H - 8 * Scale, nullptr, Scale);
}
