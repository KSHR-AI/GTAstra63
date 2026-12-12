#pragma once

#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "GameFramework/HUD.h"
#include "GameFramework/Pawn.h"
#include "AstraPilot.generated.h"

class UAudioComponent;
class UMaterialInterface;
class UMaterialInstanceDynamic;
class USceneComponent;
class USoundWaveProcedural;
class UStaticMesh;
class UTextureCube;

UCLASS()
class AAstraPilotMode : public AGameModeBase
{
    GENERATED_BODY()
public:
    AAstraPilotMode();
};

UCLASS()
class AAstraPilotHUD : public AHUD
{
    GENERATED_BODY()
public:
    virtual void DrawHUD() override;
};

UCLASS()
class AAstraPilotPawn : public APawn
{
    GENERATED_BODY()
public:
    AAstraPilotPawn();
    virtual void BeginPlay() override;
    virtual void Tick(float DeltaSeconds) override;
    virtual void CalcCamera(float DeltaTime, FMinimalViewInfo& OutResult) override;
    FString Prompt() const;

private:
    void MakeScene();
    void MakeArt();
    void ResetRoute();
    void Interact();
    void TrialStep();
    void UpdateMotor();
    void Step(double Dt, double Throttle, double Turn, double Look, bool bShift, bool bBrake);
    void Pose();
    bool NearCar() const;
    bool ClearOfCar(FVector2D P) const;

    UPROPERTY() TObjectPtr<UStaticMesh> Cube;
    UPROPERTY() TObjectPtr<UMaterialInterface> VertexPaint;
    UPROPERTY() TObjectPtr<UStaticMesh> Sphere;
    UPROPERTY() TObjectPtr<UMaterialInterface> Paint;
    UPROPERTY() TObjectPtr<UTextureCube> Daylight;

    UPROPERTY() TObjectPtr<USceneComponent> Walker;
    UPROPERTY() TObjectPtr<USceneComponent> Coupe;
    UPROPERTY() TArray<TObjectPtr<USceneComponent>> Limbs;
    UPROPERTY() TArray<TObjectPtr<USceneComponent>> Wheels;
    UPROPERTY() TArray<TObjectPtr<USceneComponent>> Doors;
    UPROPERTY() TObjectPtr<USceneComponent> SteeringWheel;
    UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> BrakeFinish;
    TArray<FQuat> WheelBases;
    FQuat SteeringBase;
    double RollAngle = 0, DoorTime = 0;
    int32 DoorSide = 0;
    UPROPERTY() TObjectPtr<USoundWaveProcedural> MotorWave;
    UPROPERTY() TObjectPtr<UAudioComponent> Motor;
    TArray<int16> MotorLoop;

    int32 TrialFrame = INDEX_NONE;
    double TrialTime = 0;
    double ResultTime = 0;
    FString TrialResult;

    FVector2D Feet;
    FVector2D Car;
    double CarYaw = 0, BodyYaw = 0, ViewYaw = 0, ViewPitch = 0, Range = 0;
    double Speed = 0, Steering = 0, Stride = 0, Swing = 0, LookDelay = 0;
    double Jump = 0, Vertical = 0;
    bool bDriving = false, bBraking = false, bShowControls = true;
};
