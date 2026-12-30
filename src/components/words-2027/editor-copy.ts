import { maxLineEnLength, maxPhotoCaptionEnLength, maxPhotoCaptionLength } from "@/lib/words-2027/letter";

// File validation and the existing checkout and sharing APIs return Chinese messages.
// Only translate known messages. A server response must never replace the English UI.
const messages = new Map<string, string>([
  ["正在查询分享链接…", "Looking up your share link…"],
  ["正在读取本机草稿…", "Opening the draft saved on this device…"],
  ["正在保存本机草稿…", "Saving the draft on this device…"],
  ["浏览器无法保存草稿，已保留当前页面。", "Your browser couldn’t save this draft. You can keep editing here."],
  ["请先登录付款时使用的账号。", "Sign in with the account you used to pay."],
  ["已恢复订单草稿，点击生成时会核对付款状态。", "Order draft restored. We’ll check payment when you create your link."],
  ["草稿已恢复，请核对内容。", "Draft restored. Please check your letter."],
  ["本机未找到草稿。请回到制作时的浏览器，勿重复付款。", "No draft found here. Return to the browser where you started. Don’t pay again."],
  ["无法读取本机草稿，请允许浏览器存储。", "Allow browser storage to open your draft."],
  ["无法查询分享链接，请刷新重试，勿重复付款。", "We couldn’t retrieve the link. Refresh to retry. Don’t pay again."],
  ["正在读取音乐…", "Loading music…"],
  ["正在核对作品…", "Checking your letter…"],
  ["正在上传作品并生成分享链接…", "Uploading your letter and creating the link…"],
  ["本机没有完整的订单草稿，请使用制作时的浏览器。", "This draft is incomplete. Use the browser where you started."],
  ["默认配乐加载失败，请重试或在「配乐」中上传音乐。", "The default track didn’t load. Try again or upload a track under Music."],
  ["作品超过 40 MB，请换用较小的照片或音乐后再试。", "Your letter exceeds 40 MB. Try smaller photos or a shorter track."],
  ["草稿未完整保存，请检查本机空间。", "Your draft couldn’t be saved. Check free space on this device."],
  ["未收到订单信息，请重试，勿重复付款。", "Order details unavailable. Retry without paying again."],
  ["浏览器未能保存草稿，请检查权限和可用空间。", "Check browser storage permissions and free space, then save your draft again."],
  ["没有收到分享链接，请重试。", "We couldn’t retrieve the share link. Try again."],
  ["请填写「送给谁」，最多 12 个字。", "Enter a recipient’s name of up to 12 characters."],
  ["署名最多 12 个字。", "Your name can contain up to 12 characters."],
  ["请写满 10 句想说的话，每句最多 36 个字。", "Complete all 10 original messages, up to 36 characters each."],
  [`英文留言每句限一行，最多 ${maxLineEnLength} 个字符，也可以留空。`, `Each English message can use one line of up to ${maxLineEnLength} characters.`],
  ["请选满 15 张自己的照片，预览示例图不会写入作品。", "Choose 15 of your own photos. Sample photos are for previews only."],
  [`每张照片可写一行配文，最多 ${maxPhotoCaptionLength} 个字，也可以留空。`, `Keep each original caption to one line of up to ${maxPhotoCaptionLength} characters.`],
  [`英文照片配文每张限一行，最多 ${maxPhotoCaptionEnLength} 个字符，也可以留空。`, `Keep each English caption to one line of up to ${maxPhotoCaptionEnLength} characters.`],
  ["请从 15 张照片中选择放映票封面。", "Choose one of your photos for the ticket."],
  ["请重新选择背景音乐。", "Select the music again."],
  ["请使用 25 MB 以内的 JPG、PNG 或 WebP 照片。", "Choose a JPG, PNG or WebP photo up to 25 MB."],
  ["有照片无法读取，请换一张再试。", "A photo couldn’t be opened. Try a different one."],
  ["单张照片处理后超过 4 MB，请换张小图。", "A processed photo exceeds 4 MB. Choose a smaller image."],
  ["请选择 12 MB 以内的 MP3、M4A、OGG 或 WAV 音乐。", "Choose an MP3, M4A, OGG or WAV file up to 12 MB."],
  ["请将音乐文件名改为 1 到 320 个字。", "Use a music filename with 1 to 320 characters."],
  ["音乐内容与文件格式不符，请重新选择。", "The audio doesn’t match its file type. Choose another track."],
  ["这首音乐无法播放，请换一个文件。", "This track can’t be played. Choose another file."],
  ["读取音乐失败，请重新选择。", "We couldn’t open that track. Choose a different file."],
  ["订单尚未支付", "Payment is still pending. Check your order before paying again."],
  ["付款通道暂未开放，仍可免费预览。", "Payments are unavailable. You can still preview your letter for free."],
  ["原订单状态待核对，请查看我的订单，勿重复付款。", "Check the status in My Orders. Don’t pay again."],
  ["当前价格待核对，暂时无法付款。", "Payment is paused while we check the price."],
  ["下单过于频繁，请稍后再试。", "Too many orders. Please wait before trying again."],
  ["生成过于频繁，请稍后重试。", "Too many requests. Please wait before trying again."],
  ["请重新检查作品和付款选项。", "Check your letter and the payment method."],
  ["作品超过 40 MB。", "Your letter exceeds 40 MB. Choose smaller files."],
  ["作品内容不完整或文件过大。", "Your letter is incomplete or a file is too large."],
  ["请核对会员状态、付款结果和原订单作品。", "Check your membership, payment status and original order draft."],
  ["有照片或音乐无法读取，请检查原文件后重试。", "We couldn’t read a photo or the audio. Check the original files and retry."],
  ["暂时无法保存作品，请稍后重试，不必重复付款。", "Your letter couldn’t be saved. Try again later without paying again."],
]);

export function editorMessage(value: string, english: boolean) {
  if (!english || !value) return value;
  const processing = value.match(/^正在处理照片 (\d+) \/ (\d+)$/);
  if (processing) return `Processing photo ${processing[1]} of ${processing[2]}…`;
  const remaining = value.match(/^最多 15 张照片，还能选择 (\d+) 张。$/);
  if (remaining) return `You can choose 15 photos in total. You can add ${remaining[1]} more.`;
  return messages.get(value) ?? "We couldn’t complete this request. Try again later. Don’t pay again.";
}
