import { ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from "class-validator";
import {
  BookingStatus,
  BrokerReplyStatus,
  ContactStatus,
  PriorityBucket,
} from "@prisma/client";

export class BoardListQueryDto {
  @ApiPropertyOptional({
    description:
      "Search by origin, destination, broker name, or load listing ID",
  })
  @IsOptional()
  @IsString()
  search?: string;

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

  @ApiPropertyOptional({ description: "Filter by dispatcher user ID" })
  @IsOptional()
  @IsUUID()
  dispatcherUserId?: string;

  @ApiPropertyOptional({ enum: PriorityBucket })
  @IsOptional()
  @IsEnum(PriorityBucket)
  priorityBucket?: PriorityBucket;

  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @ApiPropertyOptional({ default: 25, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 25;
}
