/**
 * 推送服务抽象（P1 预留扩展点）。
 * 使用抽象类以便同时作为 DI Token（interface 不能作为 Nest 注入令牌）。
 * MVP 不实现真实 APNs/FCM，仅保留抽象，避免后续改动面。
 */
export abstract class PushService {
  /** 向指定用户推送通知（MVP 为 Noop）。 */
  abstract send(userId: string, title: string, body: string): Promise<void>;
}
