import { Inject, Injectable } from '@nestjs/common';
import { assertNoCircularParent, buildProducerSnapshot } from '@insuranex/distribution-engine';
import {
  distributionChannels,
  producerAppointments,
  producerLicenses,
  producerProductEligibility,
  producers,
  producerUsers,
  type Database,
} from '@insuranex/database';
import { AppError } from '@insuranex/shared';
import { and, asc, eq } from 'drizzle-orm';

import { AuditService } from '../audit/audit.service';
import { RequestContext } from '../common/request-context';
import { DATABASE } from '../database/database.tokens';
import type {
  CreateAppointmentDto,
  CreateChannelDto,
  CreateEligibilityDto,
  CreateLicenseDto,
  CreateProducerDto,
  UpdateProducerDto,
} from './distribution.dto';

@Injectable()
export class DistributionService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly audit: AuditService,
  ) {}

  async listChannels() {
    const { tenantId } = RequestContext.requirePrincipal();
    const items = await this.db
      .select()
      .from(distributionChannels)
      .where(eq(distributionChannels.tenantId, tenantId))
      .orderBy(asc(distributionChannels.code));
    return { items };
  }

  async createChannel(dto: CreateChannelDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    const [row] = await this.db
      .insert(distributionChannels)
      .values({
        tenantId,
        code: dto.code.toUpperCase(),
        name: dto.name,
        nameKey: `distribution.channel.${dto.code.toUpperCase()}`,
        createdBy: userId,
        updatedBy: userId,
      })
      .returning();
    await this.audit.write({
      action: 'CREATE',
      resourceType: 'DISTRIBUTION_CHANNEL',
      resourceId: row!.id,
      result: 'SUCCESS',
      metadata: { code: dto.code },
    });
    return { channel: row };
  }

  async listProducers() {
    const { tenantId } = RequestContext.requirePrincipal();
    const items = await this.db
      .select()
      .from(producers)
      .where(eq(producers.tenantId, tenantId))
      .orderBy(asc(producers.producerCode));
    return { items };
  }

  async getProducer(id: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    const producer = await this.requireProducer(tenantId, id);
    const [users, appointments, licenses, eligibility, channel] = await Promise.all([
      this.db.select().from(producerUsers).where(eq(producerUsers.producerId, id)),
      this.db.select().from(producerAppointments).where(eq(producerAppointments.producerId, id)),
      this.db.select().from(producerLicenses).where(eq(producerLicenses.producerId, id)),
      this.db
        .select()
        .from(producerProductEligibility)
        .where(eq(producerProductEligibility.producerId, id)),
      producer.channelId
        ? this.db
            .select()
            .from(distributionChannels)
            .where(eq(distributionChannels.id, producer.channelId))
            .limit(1)
            .then((r) => r[0] ?? null)
        : Promise.resolve(null),
    ]);
    return {
      producer,
      channel,
      users,
      appointments,
      licenses,
      eligibility,
      snapshot: buildProducerSnapshot({
        id: producer.id,
        producerCode: producer.producerCode,
        producerType: producer.producerType,
        name: producer.name,
        legalName: producer.legalName,
        channelCode: channel?.code ?? null,
      }),
    };
  }

  async createProducer(dto: CreateProducerDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    if (dto.parentProducerId) {
      await this.assertHierarchy(tenantId, 'new', dto.parentProducerId);
    }
    const [row] = await this.db
      .insert(producers)
      .values({
        tenantId,
        producerCode: dto.producerCode,
        producerType: dto.producerType,
        name: dto.name,
        legalName: dto.legalName,
        channelId: dto.channelId ?? null,
        parentProducerId: dto.parentProducerId ?? null,
        email: dto.email,
        phone: dto.phone,
        externalReference: dto.externalReference,
        status: 'ACTIVE',
        effectiveFrom: dto.effectiveFrom ? new Date(dto.effectiveFrom) : new Date(),
        effectiveTo: dto.effectiveTo ? new Date(dto.effectiveTo) : null,
        createdBy: userId,
        updatedBy: userId,
      })
      .returning();
    await this.audit.write({
      action: 'CREATE',
      resourceType: 'PRODUCER',
      resourceId: row!.id,
      result: 'SUCCESS',
      metadata: { producerCode: dto.producerCode },
    });
    return { producer: row };
  }

  async updateProducer(id: string, dto: UpdateProducerDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    await this.requireProducer(tenantId, id);
    if (dto.parentProducerId !== undefined) {
      await this.assertHierarchy(tenantId, id, dto.parentProducerId);
    }
    const [row] = await this.db
      .update(producers)
      .set({
        name: dto.name,
        legalName: dto.legalName === undefined ? undefined : dto.legalName,
        status: dto.status,
        channelId: dto.channelId === undefined ? undefined : dto.channelId,
        parentProducerId: dto.parentProducerId === undefined ? undefined : dto.parentProducerId,
        email: dto.email === undefined ? undefined : dto.email,
        phone: dto.phone === undefined ? undefined : dto.phone,
        updatedBy: userId,
        updatedAt: new Date(),
      })
      .where(and(eq(producers.id, id), eq(producers.tenantId, tenantId)))
      .returning();
    await this.audit.write({
      action: 'UPDATE',
      resourceType: 'PRODUCER',
      resourceId: id,
      result: 'SUCCESS',
      metadata: { status: dto.status },
    });
    return { producer: row };
  }

  async listAppointments(producerId: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    await this.requireProducer(tenantId, producerId);
    const items = await this.db
      .select()
      .from(producerAppointments)
      .where(
        and(
          eq(producerAppointments.tenantId, tenantId),
          eq(producerAppointments.producerId, producerId),
        ),
      );
    return { items };
  }

  async createAppointment(producerId: string, dto: CreateAppointmentDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    await this.requireProducer(tenantId, producerId);
    const [row] = await this.db
      .insert(producerAppointments)
      .values({
        tenantId,
        producerId,
        lobId: dto.lobId ?? null,
        productId: dto.productId ?? null,
        status: 'ACTIVE',
        effectiveFrom: new Date(dto.effectiveFrom),
        effectiveTo: dto.effectiveTo ? new Date(dto.effectiveTo) : null,
        reference: dto.reference,
        createdBy: userId,
      })
      .returning();
    await this.audit.write({
      action: 'CREATE',
      resourceType: 'PRODUCER_APPOINTMENT',
      resourceId: row!.id,
      result: 'SUCCESS',
      metadata: { producerId },
    });
    return { appointment: row };
  }

  async listLicenses(producerId: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    await this.requireProducer(tenantId, producerId);
    const items = await this.db
      .select()
      .from(producerLicenses)
      .where(
        and(eq(producerLicenses.tenantId, tenantId), eq(producerLicenses.producerId, producerId)),
      );
    return { items };
  }

  async createLicense(producerId: string, dto: CreateLicenseDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    await this.requireProducer(tenantId, producerId);
    const [row] = await this.db
      .insert(producerLicenses)
      .values({
        tenantId,
        producerId,
        licenseNumber: dto.licenseNumber,
        licenseType: dto.licenseType,
        issuingAuthority: dto.issuingAuthority,
        issueDate: dto.issueDate ? new Date(dto.issueDate) : null,
        expiryDate: dto.expiryDate ? new Date(dto.expiryDate) : null,
        status: 'ACTIVE',
        createdBy: userId,
      })
      .returning();
    await this.audit.write({
      action: 'UPDATE',
      resourceType: 'PRODUCER_LICENSE',
      resourceId: row!.id,
      result: 'SUCCESS',
      metadata: { producerId },
    });
    return { license: row };
  }

  async listEligibility(producerId: string) {
    const { tenantId } = RequestContext.requirePrincipal();
    await this.requireProducer(tenantId, producerId);
    const items = await this.db
      .select()
      .from(producerProductEligibility)
      .where(
        and(
          eq(producerProductEligibility.tenantId, tenantId),
          eq(producerProductEligibility.producerId, producerId),
        ),
      );
    return { items };
  }

  async createEligibility(producerId: string, dto: CreateEligibilityDto) {
    const { tenantId, userId } = RequestContext.requirePrincipal();
    await this.requireProducer(tenantId, producerId);
    const [row] = await this.db
      .insert(producerProductEligibility)
      .values({
        tenantId,
        producerId,
        lobId: dto.lobId ?? null,
        productId: dto.productId ?? null,
        channelId: dto.channelId ?? null,
        status: 'ACTIVE',
        effectiveFrom: dto.effectiveFrom ? new Date(dto.effectiveFrom) : new Date(),
        effectiveTo: dto.effectiveTo ? new Date(dto.effectiveTo) : null,
        createdBy: userId,
      })
      .returning();
    await this.audit.write({
      action: 'UPDATE',
      resourceType: 'PRODUCER_ELIGIBILITY',
      resourceId: row!.id,
      result: 'SUCCESS',
      metadata: { producerId },
    });
    return { eligibility: row };
  }

  private async requireProducer(tenantId: string, id: string) {
    const [row] = await this.db
      .select()
      .from(producers)
      .where(and(eq(producers.id, id), eq(producers.tenantId, tenantId)))
      .limit(1);
    if (!row) throw new AppError('NOT_FOUND', 'Producer not found', 404);
    return row;
  }

  private async assertHierarchy(
    tenantId: string,
    producerId: string,
    parentProducerId: string | null,
  ) {
    if (!parentProducerId) return;
    const all = await this.db.select().from(producers).where(eq(producers.tenantId, tenantId));
    const parentsById = new Map(all.map((p) => [p.id, p.parentProducerId ?? null]));
    try {
      assertNoCircularParent({ producerId, parentProducerId, parentsById });
    } catch {
      throw new AppError('PRODUCER_HIERARCHY_CYCLE', 'Circular producer hierarchy', 400);
    }
  }
}
