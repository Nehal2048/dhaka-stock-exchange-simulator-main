// Feature 20: Company-Wise Discussion and Comments · Owner: Tahmid · Sprint 3
// Comments use their own route (/api/comments?symbol=GP) so this feature never edits
// Jubair's /api/companies/:symbol controller.
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { IsString, Length, Matches } from 'class-validator';
import { AuthGuard } from '../auth.guard';
import { CommentModel } from '../models/comment.model';

export class NewCommentBody {
  @IsString() @Matches(/^[A-Za-z0-9]{1,15}$/) symbol: string;
  @IsString() @Length(1, 1000) body: string;
}

export class EditCommentBody {
  @IsString() @Length(1, 1000) body: string;
}

@Controller('comments')
@UseGuards(AuthGuard)
export class CommentsController {
  constructor(private readonly commentModel: CommentModel) {}

  // GET /api/comments?symbol=GP -> that company's discussion, newest first
  @Get()
  findBySymbol(@Req() req: any, @Query('symbol') symbol = '') {
    return this.commentModel.findBySymbol(symbol, req.user.id);
  }

  // POST /api/comments { symbol, body }
  @Post()
  create(@Req() req: any, @Body() body: NewCommentBody) {
    return this.commentModel.create(req.user.id, body.symbol, body.body);
  }

  // PATCH /api/comments/12 { body } -> author only
  @Patch(':id')
  edit(
    @Req() req: any,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: EditCommentBody,
  ) {
    return this.commentModel.edit(req.user.id, id, body.body);
  }

  // DELETE /api/comments/12 -> the author, or an admin
  @Delete(':id')
  @HttpCode(204)
  delete(@Req() req: any, @Param('id', ParseIntPipe) id: number) {
    return this.commentModel.delete(req.user, id);
  }
}
