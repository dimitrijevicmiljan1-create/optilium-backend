import { ApiPropertyOptional } from "@nestjs/swagger";
import {
  BookingStatus,
  BrokerReplyStatus,
  ContactStatus,
} from "@prisma/client";
import { IsEnum, IsOptional, IsUUID } from "class-validator";

export class UpdateCaseStatusDto {
  @ApiPropertyOptional({ enum: ContactStatus })
  @IsOptional()
  @IsEnum(ContactStatus)
  contactStatus?: ContactStatus;

  @ApiPropertyOptional({ enum: BrokerReplyStatus })
  @IsOptional()
  @IsEnum(BrokerReplyStatus)
  brokerReplyStatus?: BrokerReplyStatus;

  @ApiPropertyOptional({ enum: BookingStatus })
  @IsOptional()
  @IsEnum(BookingStatus)
  bookingStatus?: BookingStatus;

  @ApiPropertyOptional({
    description: "Reassign case to a different dispatcher",
  })
  @IsOptional()
  @IsUUID()
  dispatcherUserId?: string;
}
