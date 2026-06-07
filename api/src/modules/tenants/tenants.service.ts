import { Injectable } from "@nestjs/common";

@Injectable()
export class TenantsService {
  getEchoCompanyId(companyId: string | null) {
    return { companyId };
  }
}
