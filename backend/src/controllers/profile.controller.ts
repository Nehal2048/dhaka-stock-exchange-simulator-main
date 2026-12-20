import { UnauthorizedException } from '@nestjs/common';
import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
} from '@nestjs/common';
import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  ValidateIf,
  MinLength,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { FileInterceptor } from '@nestjs/platform-express';
import { AuthGuard } from '../auth.guard';
import { UserModel } from '../models/user.model';
import { UseFilters } from '@nestjs/common';
import { DomainHttpFilter } from '../domain-http.filter';
const trimText = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
export class ProfileBody {
  @ValidateIf((_, value) => value !== undefined)
  @Transform(trimText)
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name?: string;
  @ValidateIf((_, value) => value !== undefined)
  @Transform(trimText)
  @IsString()
  @MaxLength(60)
  firstName?: string;
  @ValidateIf((_, value) => value !== undefined)
  @Transform(trimText)
  @IsString()
  @MaxLength(60)
  lastName?: string;
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @Transform(trimText)
  @IsString()
  @Matches(/^$|^(\+?88)?01[3-9]\d{8}$/)
  phone?: string | null;
  @ValidateIf((_, value) => value !== undefined)
  @Transform(trimText)
  @IsString()
  @MaxLength(120)
  location?: string;
}
class SessionBody {
  @IsString() @IsNotEmpty() refreshToken: string;
}
class SecurityBody extends SessionBody {
  @IsIn(['status', 'enroll', 'verify', 'unenroll']) action: string;
  @IsOptional() @IsUUID() factorId?: string;
  @IsOptional() @Matches(/^\d{6}$/) code?: string;
}
class EmailBody extends SessionBody {
  @IsEmail() email: string;
}
@Controller('profile')
@UseFilters(DomainHttpFilter)
@UseGuards(AuthGuard)
export class ProfileController {
  constructor(private readonly userModel: UserModel) {}
  @Get()
  @Header('Cache-Control', 'private, no-store')
  async get(@Req() request: any) {
    const user = await this.userModel.findByToken(request.accessToken);
    if (!user) throw new UnauthorizedException('Please log in');
    return user;
  }
  @Get(':profileId/avatar')
  @Header('Cache-Control', 'private, no-store')
  avatarForViewer(
    @Req() request: any,
    @Param('profileId', new ParseUUIDPipe()) profileId: string,
  ) {
    return this.userModel.avatarForViewer(request.user.id, profileId);
  }
  @Patch() updateProfile(@Req() request: any, @Body() body: ProfileBody) {
    return this.userModel.updateProfile(request.user.id, body);
  }
  @Post('security')
  @Header('Cache-Control', 'private, no-store')
  security(@Req() req: any, @Body() body: SecurityBody) {
    return this.userModel.security(
      req.accessToken,
      body.refreshToken,
      body.action,
      body.factorId,
      body.code,
    );
  }
  @Post('email') email(@Req() req: any, @Body() body: EmailBody) {
    return this.userModel.changeEmail(
      req.accessToken,
      body.refreshToken,
      body.email,
    );
  }
  @Post('avatar/delete')
  deleteAvatar(@Req() req: any, @Body() body: SessionBody) {
    return this.userModel.deleteAvatar(req.accessToken, body.refreshToken);
  }
  @Post('avatar')
  @UseInterceptors(
    FileInterceptor('image', {
      limits: {
        fileSize: 2 * 1024 * 1024,
        files: 1,
        fields: 1,
        fieldSize: 16384,
      },
    }),
  )
  avatar(
    @Req() req: any,
    @Body() body: SessionBody,
    @UploadedFile() file?: { buffer: Buffer; mimetype: string },
  ) {
    if (!file) throw new BadRequestException('Choose an image');
    return this.userModel.avatar(
      req.accessToken,
      body.refreshToken,
      file.buffer.toString('base64'),
      file.mimetype,
    );
  }
}
