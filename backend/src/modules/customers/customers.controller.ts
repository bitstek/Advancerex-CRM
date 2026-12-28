import type { Request, Response } from "express";

import { AppError } from "../../shared/http/http-error.js";
import * as customersService from "./customers.service.js";

export async function createV2(req: Request, res: Response): Promise<void> {
  if (!req.broker || !req.auth) {
    throw new AppError(401, "UNAUTHENTICATED", "Sign in to continue.");
  }

  const { name, email, phone, city } = req.body ?? {};
  const created = await customersService.createCustomerV2(
    req.broker.id,
    req.auth.userId,
    {
      name: String(name ?? ""),
      email: email ? String(email) : undefined,
      phone: phone ? String(phone) : undefined,
      city: city ? String(city) : undefined,
    }
  );

  res.status(201).json(created);
}

export async function listV2(req: Request, res: Response): Promise<void> {
  if (!req.broker) {
    throw new AppError(500, "TENANT_CONTEXT_MISSING", "Broker context missing.");
  }

  const search = String(req.query.search ?? "");
  const limit = Number(req.query.limit ?? 20);
  const result = await customersService.listCustomersV2(
    req.broker.id,
    search,
    limit
  );
  res.status(200).json(result);
}

/** Legacy placeholder handler kept for `/api/customers` */
export async function list(_req: Request, res: Response): Promise<void> {
  const data = await customersService.listCustomers();
  res.json({ success: true, data });
}
