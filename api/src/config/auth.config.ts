import { ConfigService } from "@nestjs/config";
import type { SignOptions } from "jsonwebtoken";

/** Options for `JwtModule.registerAsync` `useFactory` return value. */
export function getJwtModuleRegisterOptions(config: ConfigService): {
  secret: string;
  signOptions: { expiresIn: SignOptions["expiresIn"] };
} {
  return {
    secret: config.getOrThrow<string>("JWT_ACCESS_SECRET"),
    signOptions: {
      expiresIn: (config.get<string>("JWT_ACCESS_EXPIRES_IN") ??
        "7d") as SignOptions["expiresIn"],
    },
  };
}
