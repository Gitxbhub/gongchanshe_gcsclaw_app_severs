import { Controller, Get } from '@nestjs/common';

/** 健康检查：GET /api/health -> 200 */
@Controller()
export class HealthController {
  @Get('health')
  health(): { status: string; timestamp: string } {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
    };
  }
}
