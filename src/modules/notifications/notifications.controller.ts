import { Controller, Post, Body, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { NotificationsService } from './notifications.service';
import { CreateTicketDto, ReplyTicketDto } from './dto/notifications.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { SWAGGER_TAGS } from '../../common/swagger/swagger.config';

@ApiTags(SWAGGER_TAGS.NOTIFICATIONS)
@ApiBearerAuth('access-token')
@Controller('notifications')
@UseGuards(JwtAuthGuard)
export class NotificationsController {
  constructor(private notificationsService: NotificationsService) {}

  @Post('tickets')
  @ApiOperation({ summary: 'Create support ticket' })
  createTicket(@CurrentUser() user: { id: string }, @Body() body: CreateTicketDto) {
    return this.notificationsService.createTicket(user.id, body.subject, body.orderId, body.priority);
  }

  @Post('tickets/:ticketId/reply')
  @ApiOperation({ summary: 'Reply to support ticket' })
  replyToTicket(@CurrentUser() user: { id: string }, @Body() body: ReplyTicketDto) {
    return this.notificationsService.replyToTicket(body.ticketId, user.id, body.message, body.attachments);
  }
}
