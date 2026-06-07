import { Injectable, NotFoundException } from "@nestjs/common";
import { JwtUserPayload } from "../../common/decorators/current-user.decorator";
import { TenantPrismaService } from "../../common/infrastructure/tenant-prisma.service";

@Injectable()
export class UsersService {
  constructor(private readonly tenantPrisma: TenantPrismaService) {}

  async getMe(user: JwtUserPayload) {
    return await this.tenantPrisma.withCompanyId(
      user.companyId!,
      async (tx) => {
        const row = await tx.user.findUnique({
          where: { id: user.sub },
          select: {
            id: true,
            email: true,
            fullName: true,
            role: true,
            companyId: true,
            status: true,
            createdAt: true,
            updatedAt: true,
          },
        });
        if (!row) throw new NotFoundException("User not found");
        return row;
      },
    );
  }
}
