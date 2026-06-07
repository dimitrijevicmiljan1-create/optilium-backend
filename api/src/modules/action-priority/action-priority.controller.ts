import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import { AuthGuard } from "@nestjs/passport";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  CurrentUser,
  JwtUserPayload,
} from "../../common/decorators/current-user.decorator";
import { AddNoteDto } from "./dto/add-note.dto";
import { BoardListQueryDto } from "./dto/board-list.query.dto";
import { BookLoadCommandDto } from "./dto/book-load.command.dto";
import { RecordContactAttemptDto } from "./dto/record-contact-attempt.dto";
import { UpdateCaseStatusDto } from "./dto/update-case-status.dto";
import { BoardCaseCommandService } from "./services/board-case-command.service";
import { BoardReadService } from "./services/board-read.service";
import { BookFromRecommendationService } from "./services/book-from-recommendation.service";

@ApiTags("action-priority-board")
@ApiBearerAuth("access-token")
@UseGuards(AuthGuard("jwt"))
@Controller("command-center/action-priority-board")
export class ActionPriorityController {
  constructor(
    private readonly boardRead: BoardReadService,
    private readonly bookService: BookFromRecommendationService,
    private readonly command: BoardCaseCommandService,
  ) {}

  @Get()
  @ApiOperation({ summary: "Action Priority Board list with filters" })
  list(@CurrentUser() user: JwtUserPayload, @Query() query: BoardListQueryDto) {
    if (!user.companyId) throw new UnauthorizedException();
    return this.boardRead.list(user.companyId, query);
  }

  @Get(":caseId")
  @ApiOperation({ summary: "Detail modal payload for a board case" })
  detail(@CurrentUser() user: JwtUserPayload, @Param("caseId") caseId: string) {
    if (!user.companyId) throw new UnauthorizedException();
    return this.boardRead.detail(caseId, user.companyId);
  }

  @Post("book")
  @ApiOperation({ summary: "Book a load from a recommendation" })
  book(@CurrentUser() user: JwtUserPayload, @Body() dto: BookLoadCommandDto) {
    if (!user.companyId) throw new UnauthorizedException();
    return this.bookService.execute(user.companyId, user.sub, dto);
  }

  @Post("book-and-contact")
  @ApiOperation({ summary: "Book a load and mark broker contact as pending" })
  bookAndContact(
    @CurrentUser() user: JwtUserPayload,
    @Body() dto: BookLoadCommandDto,
  ) {
    if (!user.companyId) throw new UnauthorizedException();
    return this.command.bookAndContact(user.companyId, user.sub, dto);
  }

  @Patch(":caseId/status")
  @ApiOperation({ summary: "Update contact, broker reply, or booking status" })
  updateStatus(
    @CurrentUser() user: JwtUserPayload,
    @Param("caseId") caseId: string,
    @Body() dto: UpdateCaseStatusDto,
  ) {
    if (!user.companyId) throw new UnauthorizedException();
    return this.command.updateStatus(caseId, user.companyId, user.sub, dto);
  }

  @Post(":caseId/contact-attempt")
  @ApiOperation({ summary: "Record a contact attempt toward the broker" })
  recordContactAttempt(
    @CurrentUser() user: JwtUserPayload,
    @Param("caseId") caseId: string,
    @Body() dto: RecordContactAttemptDto,
  ) {
    if (!user.companyId) throw new UnauthorizedException();
    return this.command.recordContactAttempt(
      caseId,
      user.companyId,
      user.sub,
      dto,
    );
  }

  @Post(":caseId/notes")
  @ApiOperation({ summary: "Add or replace note on a board case" })
  addNote(
    @CurrentUser() user: JwtUserPayload,
    @Param("caseId") caseId: string,
    @Body() dto: AddNoteDto,
  ) {
    if (!user.companyId) throw new UnauthorizedException();
    return this.command.addNote(caseId, user.companyId, user.sub, dto.note);
  }
}
