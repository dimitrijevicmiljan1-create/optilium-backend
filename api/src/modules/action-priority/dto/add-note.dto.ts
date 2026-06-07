import { ApiProperty } from "@nestjs/swagger";
import { IsString, MaxLength, MinLength } from "class-validator";

export class AddNoteDto {
  @ApiProperty({ description: "Note content", maxLength: 2000 })
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  note: string;
}
