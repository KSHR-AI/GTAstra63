using UnrealBuildTool;

public class AstraPilot : ModuleRules
{
    public AstraPilot(ReadOnlyTargetRules Target) : base(Target)
    {
        PrivateDependencyModuleNames.Add("ProceduralMeshComponent");
        PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
        PublicDependencyModuleNames.AddRange(new[] { "Core", "CoreUObject", "Engine", "InputCore" });
    }
}
