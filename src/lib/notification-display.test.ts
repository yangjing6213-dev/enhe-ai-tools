import { describe, expect, it } from "vitest";
import { getNotificationDisplay } from "@/lib/notification-display";

it("renders the review alert in the recipient's language with the original product name", () => {
  const notice = { type: "admin_comment_review", title: "新评论待审核", content: "ENHE Studio" };
  expect(getNotificationDisplay(notice, "en")).toEqual({ title: "New comment for review", content: "ENHE Studio" });
  expect(getNotificationDisplay(notice, "zh")).toEqual({ title: notice.title, content: notice.content });
});

it("shows the transaction status, product and payment channel in the admin inbox", () => {
  const message = { type: "admin_transaction_paid", title: "付款成功，权益已开通", content: "#ORDER · Demo · ¥9.90 · WeChat Pay" };
  expect(getNotificationDisplay(message, "en")).toEqual({ title: "Payment received and access granted", content: message.content });
  expect(getNotificationDisplay(message, "zh").content).toBe("#ORDER · Demo · ¥9.90 · 微信支付");
});

describe("getNotificationDisplay", () => {
  it("keeps stored notification copy in Chinese mode", () => {
    const display = getNotificationDisplay(
      {
        type: "payment_review",
        title: "付款审核已通过",
        content: "订单 ENHE202605230001 已审核通过，相关权益已完成开通。"
      },
      "zh"
    );

    expect(display.title).toBe("付款审核已通过");
    expect(display.content).toContain("相关权益已完成开通");
  });

  it("translates payment review notifications in English mode", () => {
    const display = getNotificationDisplay(
      {
        type: "payment_review",
        title: "付款审核已通过",
        content: "订单 ENHE202605230001 已审核通过，相关权益已完成开通。"
      },
      "en"
    );

    expect(display.title).toBe("Payment review approved");
    expect(display.content).toBe("Order ENHE202605230001 has been approved and the related benefits are now active.");
  });

  it("translates refund request notifications in English mode", () => {
    const display = getNotificationDisplay(
      {
        type: "refund_request",
        title: "售后/退款申请已提交",
        content: "订单 ENHE202605230002 的售后/退款申请已提交，管理员处理后会在这里通知你。"
      },
      "en"
    );

    expect(display.title).toBe("After-sales/refund request submitted");
    expect(display.content).toContain("Order ENHE202605230002");
    expect(display.content).toContain("within 2 hours");
  });

  it("translates VIP cancellation notifications in English mode", () => {
    const display = getNotificationDisplay(
      {
        type: "vip_adjustment",
        title: "VIP 权益已调整",
        content: "管理员已取消你的 VIP 权益。原因：售后退款"
      },
      "en"
    );

    expect(display.title).toBe("VIP benefits adjusted");
    expect(display.content).toBe("Your VIP benefits were cancelled by an admin. Reason: 售后退款");
  });

  it("shows creator messages in English while preserving the user's message", () => {
    const display = getNotificationDisplay(
      {
        type: "creator_message",
        title: "收到新的创作者联系消息",
        content: "发送者：Alice\n产品：Writer\n留言：\nCould you share the supported systems?"
      },
      "en"
    );

    expect(display.title).toBe("New creator message");
    expect(display.content).toContain("From Alice about Writer");
    expect(display.content).toContain("Could you share the supported systems?");
  });

  it("renders creator-message replies in English", () => {
    const display = getNotificationDisplay({
      type: "creator_message_reply",
      title: "收到创作者留言回复",
      content: "回复者：Alice\n产品：Writer\n回复：\nPlease check the installation guide.",
    }, "en");

    expect(display.title).toBe("Creator message reply");
    expect(display.content).toContain("Reply from Alice about Writer");
    expect(display.content).toContain("Please check the installation guide.");
  });
});
