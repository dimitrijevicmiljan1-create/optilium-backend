import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { JwtUserPayload } from "../../common/decorators/current-user.decorator";
import { TenantPrismaService } from "../../common/infrastructure/tenant-prisma.service";

@Injectable()
export class CompaniesService {
  constructor(private readonly tenantPrisma: TenantPrismaService) {}

  async getMeForUser(user: JwtUserPayload) {
    if (!user.companyId) {
      throw new BadRequestException("User has no company context");
    }
    return await this.tenantPrisma.withCompanyId(user.companyId, async (tx) => {
      const company = await tx.company.findUnique({
        where: { id: user.companyId! },
      });
      if (!company) throw new NotFoundException("Company not found");
      return company;
    });
  }
}
