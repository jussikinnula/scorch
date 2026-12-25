using UnrealBuildTool;

public class Scorch : ModuleRules
{
	public Scorch(ReadOnlyTargetRules Target) : base(Target)
	{
		PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
		PublicDependencyModuleNames.AddRange(new[] { "Core", "CoreUObject", "Engine" });
		PrivateDependencyModuleNames.AddRange(new[] {
			"GeometryCore", "GeometryFramework", "Json", "Niagara", "RHI", "RenderCore", "WebSockets"
		});
	}
}
