INSERT INTO tool_categories (id, name, type, description, sort_order, status, created_at, updated_at)
SELECT seed.id, seed.name, 'comfyui_workflow', seed.description, seed.sort_order, 'active', NOW(), NOW()
FROM (VALUES
  ('cat-comfyui-chat-20261130', '对话', 'ComfyUI 对话及大语言模型流程', 10),
  ('cat-comfyui-text-image-20261130', '文生图', '由文本提示生成图像', 20),
  ('cat-comfyui-image-image-20261130', '图生图', '使用输入图片进行重绘、编辑或风格转换', 30),
  ('cat-comfyui-multi-reference-20261130', '多图参考生图', '使用多个参考图控制生成结果', 40),
  ('cat-comfyui-text-video-20261130', '文生视频', '由文本提示生成视频', 50),
  ('cat-comfyui-image-video-20261130', '图生视频', '由图像生成动态视频', 60),
  ('cat-comfyui-multifunction-20261130', '多功能', '组合多种生成或处理能力的工作流', 70),
  ('cat-comfyui-audio-20261130', '音频生成', '语音、音乐及音频处理工作流', 80),
  ('cat-comfyui-upscale-20261130', '放大修复与控制', '超分辨率、修复、ControlNet 与 LoRA 工作流', 90),
  ('cat-comfyui-other-20261130', '其他工作流', '其他 ComfyUI 工作流', 100),
  ('cat-model-official-20261130', '官方模型', '模型官方发布的权重或版本', 5),
  ('cat-model-safety-evaluation-20261130', '安全评测模型', '用于评估拒答、提示注入防护和安全策略表现的本地测试模型', 6)
) AS seed(id, name, description, sort_order)
WHERE NOT EXISTS (
  SELECT 1
  FROM tool_categories existing
  WHERE existing.type = CASE
    WHEN seed.id LIKE 'cat-model-%' THEN 'ai_model'::"ToolType"
    ELSE 'comfyui_workflow'::"ToolType"
  END
    AND existing.name = seed.name
);
