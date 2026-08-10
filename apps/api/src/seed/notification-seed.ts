/**
 * Phase 18 — seed notification definitions + localized templates per tenant.
 */
import {
  notificationDefinitionVersions,
  notificationDefinitions,
  notificationTemplates,
  notificationTemplateVersions,
  type Database,
} from '@insuranex/database';
import { createHash } from 'node:crypto';
import { and, eq } from 'drizzle-orm';

const LOCALES = ['en-US', 'vi-VN', 'zh-CN', 'hi-IN'] as const;

type EventSeed = {
  eventCode: string;
  code: string;
  name: string;
  templateCode: string;
  priority: 'LOW' | 'NORMAL' | 'HIGH' | 'CRITICAL';
  isMandatory?: boolean;
  channels: Array<'IN_APP' | 'EMAIL'>;
  recipients: Array<{ type: 'RESOURCE_OWNER' | 'ASSIGNED_USER' | 'CUSTOMER' | 'ROLE'; roleCode?: string }>;
  routeKey: string;
  copy: Record<(typeof LOCALES)[number], { subject: string; title: string; body: string }>;
};

const EVENTS: EventSeed[] = [
  {
    eventCode: 'QUOTE_APPROVAL_REQUIRED',
    code: 'quote.approval.required',
    name: 'Quote Approval Required',
    templateCode: 'quote.approval.required',
    priority: 'HIGH',
    channels: ['IN_APP', 'EMAIL'],
    recipients: [{ type: 'RESOURCE_OWNER' }, { type: 'ASSIGNED_USER' }],
    routeKey: 'quote.detail',
    copy: {
      'en-US': {
        subject: 'Quote {{quote.quoteNumber}} requires approval',
        title: 'Quote approval required',
        body: 'Hello {{user.displayName}},\n\nQuote {{quote.quoteNumber}} (premium {{quote.premium}} {{quote.currencyCode}}) requires your approval.',
      },
      'vi-VN': {
        subject: 'Báo giá {{quote.quoteNumber}} cần phê duyệt',
        title: 'Cần phê duyệt báo giá',
        body: 'Xin chào {{user.displayName}},\n\nBáo giá {{quote.quoteNumber}} cần được phê duyệt.',
      },
      'zh-CN': {
        subject: '报价 {{quote.quoteNumber}} 需要审批',
        title: '报价待审批',
        body: '您好 {{user.displayName}}，\n\n报价 {{quote.quoteNumber}} 需要审批。',
      },
      'hi-IN': {
        subject: 'कोट {{quote.quoteNumber}} को अनुमोदन चाहिए',
        title: 'कोट अनुमोदन आवश्यक',
        body: 'नमस्ते {{user.displayName}},\n\nकोट {{quote.quoteNumber}} का अनुमोदन आवश्यक है।',
      },
    },
  },
  {
    eventCode: 'POLICY_ISSUED',
    code: 'policy.issued',
    name: 'Policy Issued',
    templateCode: 'policy.issued',
    priority: 'NORMAL',
    isMandatory: true,
    channels: ['IN_APP', 'EMAIL'],
    recipients: [{ type: 'CUSTOMER' }, { type: 'RESOURCE_OWNER' }],
    routeKey: 'policy.detail',
    copy: {
      'en-US': {
        subject: 'Policy {{policy.policyNumber}} issued',
        title: 'Policy issued',
        body: 'Hello {{customer.name}},\n\nYour policy {{policy.policyNumber}} has been issued.\nPremium: {{policy.premium}} {{policy.currencyCode}}',
      },
      'vi-VN': {
        subject: 'Hợp đồng {{policy.policyNumber}} đã phát hành',
        title: 'Hợp đồng đã phát hành',
        body: 'Xin chào {{customer.name}},\n\nHợp đồng {{policy.policyNumber}} đã được phát hành.',
      },
      'zh-CN': {
        subject: '保单 {{policy.policyNumber}} 已签发',
        title: '保单已签发',
        body: '您好 {{customer.name}}，\n\n保单 {{policy.policyNumber}} 已签发。',
      },
      'hi-IN': {
        subject: 'पॉलिसी {{policy.policyNumber}} जारी',
        title: 'पॉलिसी जारी',
        body: 'नमस्ते {{customer.name}},\n\nआपकी पॉलिसी {{policy.policyNumber}} जारी कर दी गई है।',
      },
    },
  },
  {
    eventCode: 'CLAIM_REGISTERED',
    code: 'claim.registered',
    name: 'Claim Registered',
    templateCode: 'claim.registered',
    priority: 'HIGH',
    channels: ['IN_APP', 'EMAIL'],
    recipients: [{ type: 'RESOURCE_OWNER' }],
    routeKey: 'claim.detail',
    copy: {
      'en-US': {
        subject: 'Claim {{claim.claimNumber}} registered',
        title: 'Claim registered',
        body: 'Claim {{claim.claimNumber}} has been registered (status {{claim.status}}).',
      },
      'vi-VN': {
        subject: 'Bồi thường {{claim.claimNumber}} đã đăng ký',
        title: 'Bồi thường đã đăng ký',
        body: 'Hồ sơ {{claim.claimNumber}} đã được đăng ký.',
      },
      'zh-CN': {
        subject: '理赔 {{claim.claimNumber}} 已登记',
        title: '理赔已登记',
        body: '理赔 {{claim.claimNumber}} 已登记。',
      },
      'hi-IN': {
        subject: 'दावा {{claim.claimNumber}} पंजीकृत',
        title: 'दावा पंजीकृत',
        body: 'दावा {{claim.claimNumber}} पंजीकृत हो गया है।',
      },
    },
  },
  {
    eventCode: 'WORKFLOW_TASK_CREATED',
    code: 'workflow.task.created',
    name: 'Workflow Task Created',
    templateCode: 'workflow.task.created',
    priority: 'HIGH',
    channels: ['IN_APP', 'EMAIL'],
    recipients: [{ type: 'ASSIGNED_USER' }, { type: 'RESOURCE_OWNER' }],
    routeKey: 'workflow.task',
    copy: {
      'en-US': {
        subject: 'New workflow task',
        title: 'Workflow task created',
        body: 'A new workflow task was created for {{workflow.resourceType}}.',
      },
      'vi-VN': {
        subject: 'Nhiệm vụ quy trình mới',
        title: 'Nhiệm vụ được tạo',
        body: 'Một nhiệm vụ quy trình mới đã được tạo.',
      },
      'zh-CN': {
        subject: '新的工作流任务',
        title: '工作流任务已创建',
        body: '已创建新的工作流任务。',
      },
      'hi-IN': {
        subject: 'नया वर्कफ़्लो कार्य',
        title: 'वर्कफ़्लो कार्य बनाया गया',
        body: 'एक नया वर्कफ़्लो कार्य बनाया गया है।',
      },
    },
  },
  {
    eventCode: 'WORKFLOW_TASK_ASSIGNED',
    code: 'workflow.task.assigned',
    name: 'Workflow Task Assigned',
    templateCode: 'workflow.task.assigned',
    priority: 'HIGH',
    channels: ['IN_APP', 'EMAIL'],
    recipients: [{ type: 'ASSIGNED_USER' }],
    routeKey: 'workflow.task',
    copy: {
      'en-US': {
        subject: 'Workflow task assigned to you',
        title: 'Task assigned',
        body: 'A workflow task was assigned to you.',
      },
      'vi-VN': {
        subject: 'Nhiệm vụ được giao cho bạn',
        title: 'Nhiệm vụ đã giao',
        body: 'Một nhiệm vụ quy trình đã được giao cho bạn.',
      },
      'zh-CN': {
        subject: '工作流任务已分配给您',
        title: '任务已分配',
        body: '已向您分配工作流任务。',
      },
      'hi-IN': {
        subject: 'वर्कफ़्लो कार्य आपको सौंपा गया',
        title: 'कार्य सौंपा गया',
        body: 'आपको एक वर्कफ़्लो कार्य सौंपा गया है।',
      },
    },
  },
  {
    eventCode: 'WORKFLOW_APPROVED',
    code: 'workflow.approved',
    name: 'Workflow Approved',
    templateCode: 'workflow.approved',
    priority: 'NORMAL',
    channels: ['IN_APP', 'EMAIL'],
    recipients: [{ type: 'RESOURCE_OWNER' }],
    routeKey: 'workflow.instance',
    copy: {
      'en-US': {
        subject: 'Workflow approved',
        title: 'Workflow approved',
        body: 'The workflow for {{workflow.resourceType}} was approved.',
      },
      'vi-VN': {
        subject: 'Quy trình đã phê duyệt',
        title: 'Đã phê duyệt',
        body: 'Quy trình đã được phê duyệt.',
      },
      'zh-CN': {
        subject: '工作流已批准',
        title: '已批准',
        body: '工作流已批准。',
      },
      'hi-IN': {
        subject: 'वर्कफ़्लो अनुमोदित',
        title: 'अनुमोदित',
        body: 'वर्कफ़्लो अनुमोदित हो गया है।',
      },
    },
  },
  {
    eventCode: 'WORKFLOW_REJECTED',
    code: 'workflow.rejected',
    name: 'Workflow Rejected',
    templateCode: 'workflow.rejected',
    priority: 'HIGH',
    channels: ['IN_APP', 'EMAIL'],
    recipients: [{ type: 'RESOURCE_OWNER' }],
    routeKey: 'workflow.instance',
    copy: {
      'en-US': {
        subject: 'Workflow rejected',
        title: 'Workflow rejected',
        body: 'The workflow for {{workflow.resourceType}} was rejected.',
      },
      'vi-VN': {
        subject: 'Quy trình bị từ chối',
        title: 'Bị từ chối',
        body: 'Quy trình đã bị từ chối.',
      },
      'zh-CN': {
        subject: '工作流已拒绝',
        title: '已拒绝',
        body: '工作流已拒绝。',
      },
      'hi-IN': {
        subject: 'वर्कफ़्लो अस्वीकृत',
        title: 'अस्वीकृत',
        body: 'वर्कफ़्लो अस्वीकृत हो गया है।',
      },
    },
  },
  {
    eventCode: 'DOCUMENT_GENERATED',
    code: 'document.generated',
    name: 'Document Generated',
    templateCode: 'document.generated',
    priority: 'NORMAL',
    channels: ['IN_APP', 'EMAIL'],
    recipients: [{ type: 'RESOURCE_OWNER' }],
    routeKey: 'document.detail',
    copy: {
      'en-US': {
        subject: 'Document {{document.documentNumber}} ready',
        title: 'Document generated',
        body: 'Document {{document.typeCode}} ({{document.documentNumber}}) is ready to download.',
      },
      'vi-VN': {
        subject: 'Tài liệu {{document.documentNumber}} sẵn sàng',
        title: 'Tài liệu đã tạo',
        body: 'Tài liệu {{document.typeCode}} đã sẵn sàng.',
      },
      'zh-CN': {
        subject: '文档 {{document.documentNumber}} 已就绪',
        title: '文档已生成',
        body: '文档 {{document.typeCode}} 已就绪。',
      },
      'hi-IN': {
        subject: 'दस्तावेज़ {{document.documentNumber}} तैयार',
        title: 'दस्तावेज़ तैयार',
        body: 'दस्तावेज़ {{document.typeCode}} डाउनलोड के लिए तैयार है।',
      },
    },
  },
];

export async function seedTenantNotifications(
  db: Database,
  tenantId: string,
  userId?: string | null,
) {
  for (const event of EVENTS) {
    await seedEvent(db, tenantId, userId, event);
  }
}

async function seedEvent(
  db: Database,
  tenantId: string,
  userId: string | null | undefined,
  event: EventSeed,
) {
  const [existingDef] = await db
    .select()
    .from(notificationDefinitions)
    .where(
      and(
        eq(notificationDefinitions.tenantId, tenantId),
        eq(notificationDefinitions.code, event.code),
      ),
    )
    .limit(1);
  if (existingDef) return;

  const [definition] = await db
    .insert(notificationDefinitions)
    .values({
      tenantId,
      code: event.code,
      name: event.name,
      eventCode: event.eventCode,
      status: 'PUBLISHED',
      priority: event.priority,
      isSystem: true,
      isMandatory: event.isMandatory ?? false,
      currentVersionNumber: 1,
      createdBy: userId ?? null,
      updatedBy: userId ?? null,
    })
    .returning();

  const config = {
    channels: event.channels,
    templateCode: event.templateCode,
    recipients: event.recipients,
    routeKey: event.routeKey,
  };
  await db.insert(notificationDefinitionVersions).values({
    tenantId,
    definitionId: definition!.id,
    versionNumber: 1,
    status: 'PUBLISHED',
    config,
    checksum: createHash('sha256').update(JSON.stringify(config)).digest('hex'),
    publishedAt: new Date(),
    publishedBy: userId ?? null,
    createdBy: userId ?? null,
  });

  for (const channel of event.channels) {
    const [template] = await db
      .insert(notificationTemplates)
      .values({
        tenantId,
        code: event.templateCode,
        name: `${event.name} (${channel})`,
        channel,
        status: 'PUBLISHED',
        isSystem: true,
        currentVersionNumber: 1,
        createdBy: userId ?? null,
        updatedBy: userId ?? null,
      })
      .returning();

    for (const locale of LOCALES) {
      const copy = event.copy[locale];
      const bodyHtml = `<p>${copy.body.replace(/\n/g, '<br/>')}</p>`;
      await db.insert(notificationTemplateVersions).values({
        tenantId,
        templateId: template!.id,
        versionNumber: 1,
        status: 'PUBLISHED',
        locale,
        subject: channel === 'EMAIL' ? copy.subject : null,
        title: copy.title,
        bodyText: copy.body,
        bodyHtml: channel === 'EMAIL' ? bodyHtml : null,
        checksum: createHash('sha256').update(`${locale}|${copy.body}`).digest('hex'),
        publishedAt: new Date(),
        publishedBy: userId ?? null,
        createdBy: userId ?? null,
      });
    }
  }
}
