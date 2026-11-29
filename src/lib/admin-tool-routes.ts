type AdminToolType = "software" | "online" | "skill_learning" | "ai_skill" | "ai_workflow" | "ai_model" | "comfyui_workflow";

export function getAdminToolBasePath(type: AdminToolType) {
  if (type === "software") return "/admin/software";
  if (type === "online") return "/admin/online-tools";
  if (type === "ai_skill") return "/admin/ai-skills";
  if (type === "ai_workflow") return "/admin/ai-workflows";
  if (type === "comfyui_workflow") return "/admin/comfyui-workflows";
  if (type === "ai_model") return "/admin/ai-models";
  return "/admin/skill-learning";
}

export function getAdminToolEditPath(type: AdminToolType, id: string) {
  return `${getAdminToolBasePath(type)}/${id}`;
}

export function getAdminToolNewPath(type: AdminToolType) {
  return getAdminToolEditPath(type, "new");
}
