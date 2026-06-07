import { ApiProperty } from "@nestjs/swagger";
import { IsEmail, IsString, MinLength } from "class-validator";

export class LoginDto {
  @ApiProperty({
    example: "admin@demo.local",
    description: "Account email (must match an active user).",
  })
  @IsEmail()
  email!: string;

  @ApiProperty({
    example: "ChangeMe123!",
    description: "Plaintext password for the account.",
    minLength: 1,
    format: "password",
  })
  @IsString()
  @MinLength(1)
  password!: string;
}
