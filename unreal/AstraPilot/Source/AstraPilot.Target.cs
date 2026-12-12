using UnrealBuildTool;

public class AstraPilotTarget : TargetRules
{
    public AstraPilotTarget(TargetInfo Target) : base(Target)
    {
        Type = TargetType.Game;
        DefaultBuildSettings = BuildSettingsVersion.V8;
        IncludeOrderVersion = EngineIncludeOrderVersion.Unreal5_9;
        ExtraModuleNames.Add("AstraPilot");
    }
}
