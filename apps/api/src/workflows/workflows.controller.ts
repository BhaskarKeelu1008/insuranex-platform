import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';

import { RequirePermissions } from '../common/auth.decorators';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import {
  cloneWorkflowSchema,
  createWorkflowSchema,
  createWorkflowVersionSchema,
  delegateTaskSchema,
  previewWorkflowSchema,
  startWorkflowSchema,
  transitionCommentSchema,
  updateWorkflowSchema,
  updateWorkflowVersionSchema,
  type CloneWorkflowDto,
  type CreateWorkflowDto,
  type CreateWorkflowVersionDto,
  type DelegateTaskDto,
  type PreviewWorkflowDto,
  type StartWorkflowDto,
  type TransitionCommentDto,
  type UpdateWorkflowDto,
  type UpdateWorkflowVersionDto,
} from './workflows.dto';
import { WorkflowsService } from './workflows.service';

@Controller()
export class WorkflowsController {
  constructor(private readonly workflows: WorkflowsService) {}

  @Get('workflows')
  @RequirePermissions('WORKFLOW:VIEW')
  list(@Query('resourceType') resourceType?: string) {
    return this.workflows.listDefinitions(resourceType);
  }

  @Post('workflows')
  @RequirePermissions('WORKFLOW:CREATE')
  create(@Body(new ZodValidationPipe(createWorkflowSchema)) body: CreateWorkflowDto) {
    return this.workflows.createDefinition(body);
  }

  @Get('workflows/dashboard')
  @RequirePermissions('WORKFLOW:TASK_VIEW')
  dashboard() {
    return this.workflows.dashboard();
  }

  @Get('workflows/:id')
  @RequirePermissions('WORKFLOW:VIEW')
  get(@Param('id') id: string) {
    return this.workflows.getDefinition(id);
  }

  @Patch('workflows/:id')
  @RequirePermissions('WORKFLOW:EDIT')
  update(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateWorkflowSchema)) body: UpdateWorkflowDto,
  ) {
    return this.workflows.updateDefinition(id, body);
  }

  @Post('workflows/:id/clone')
  @RequirePermissions('WORKFLOW:CREATE')
  clone(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(cloneWorkflowSchema)) body: CloneWorkflowDto,
  ) {
    return this.workflows.cloneDefinition(id, body);
  }

  @Get('workflows/:id/versions')
  @RequirePermissions('WORKFLOW:VIEW')
  async versions(@Param('id') id: string) {
    const data = await this.workflows.getDefinition(id);
    return { items: data.versions };
  }

  @Post('workflows/:id/versions')
  @RequirePermissions('WORKFLOW:EDIT')
  createVersion(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(createWorkflowVersionSchema)) body: CreateWorkflowVersionDto,
  ) {
    return this.workflows.createVersion(id, body);
  }

  @Patch('workflows/:id/versions/:versionId')
  @RequirePermissions('WORKFLOW:EDIT')
  updateVersion(
    @Param('id') id: string,
    @Param('versionId') versionId: string,
    @Body(new ZodValidationPipe(updateWorkflowVersionSchema)) body: UpdateWorkflowVersionDto,
  ) {
    return this.workflows.updateVersion(id, versionId, body);
  }

  @Post('workflows/:id/versions/:versionId/validate')
  @RequirePermissions('WORKFLOW:VALIDATE')
  validate(@Param('id') id: string, @Param('versionId') versionId: string) {
    return this.workflows.validateVersion(id, versionId);
  }

  @Post('workflows/:id/versions/:versionId/submit')
  @RequirePermissions('WORKFLOW:SUBMIT')
  submit(@Param('id') id: string, @Param('versionId') versionId: string) {
    return this.workflows.submitVersion(id, versionId);
  }

  @Post('workflows/:id/versions/:versionId/approve')
  @RequirePermissions('WORKFLOW:APPROVE')
  approve(@Param('id') id: string, @Param('versionId') versionId: string) {
    return this.workflows.approveVersion(id, versionId);
  }

  @Post('workflows/:id/versions/:versionId/publish')
  @RequirePermissions('WORKFLOW:PUBLISH')
  publish(@Param('id') id: string, @Param('versionId') versionId: string) {
    return this.workflows.publishVersion(id, versionId);
  }

  @Post('workflows/:id/versions/:versionId/preview')
  @RequirePermissions('WORKFLOW:VIEW')
  previewVersion(
    @Param('id') id: string,
    @Param('versionId') versionId: string,
    @Body(new ZodValidationPipe(previewWorkflowSchema)) body: PreviewWorkflowDto,
  ) {
    return this.workflows.preview(id, versionId, body);
  }

  @Post('workflows/:id/preview')
  @RequirePermissions('WORKFLOW:VIEW')
  preview(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(previewWorkflowSchema)) body: PreviewWorkflowDto,
  ) {
    return this.workflows.preview(id, null, body);
  }

  @Get('workflow-instances')
  @RequirePermissions('WORKFLOW:VIEW')
  listInstances(
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('status') status?: string,
    @Query('resourceType') resourceType?: string,
  ) {
    return this.workflows.listInstances({ page, pageSize, status, resourceType });
  }

  @Post('workflow-instances')
  @RequirePermissions('WORKFLOW:START')
  start(@Body(new ZodValidationPipe(startWorkflowSchema)) body: StartWorkflowDto) {
    return this.workflows.startWorkflow(body);
  }

  @Get('workflow-instances/:id')
  @RequirePermissions('WORKFLOW:VIEW')
  getInstance(@Param('id') id: string) {
    return this.workflows.getInstance(id);
  }

  @Post('workflow-instances/:id/cancel')
  @RequirePermissions('WORKFLOW:CANCEL')
  cancel(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(transitionCommentSchema)) body: TransitionCommentDto,
  ) {
    return this.workflows.cancelInstance(id, body);
  }

  @Get('workflow-tasks')
  @RequirePermissions('WORKFLOW:TASK_VIEW')
  listTasks(
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('status') status?: string,
    @Query('mine') mine?: string,
  ) {
    return this.workflows.listTasks({ page, pageSize, status, mine });
  }

  @Get('workflow-tasks/:id')
  @RequirePermissions('WORKFLOW:TASK_VIEW')
  getTask(@Param('id') id: string) {
    return this.workflows.getTask(id);
  }

  @Post('workflow-tasks/:id/claim')
  @RequirePermissions('WORKFLOW:TASK_CLAIM')
  claim(@Param('id') id: string) {
    return this.workflows.claimTask(id);
  }

  @Post('workflow-tasks/:id/release')
  @RequirePermissions('WORKFLOW:TASK_RELEASE')
  release(@Param('id') id: string) {
    return this.workflows.releaseTask(id);
  }

  @Post('workflow-tasks/:id/approve')
  @RequirePermissions('WORKFLOW:TASK_APPROVE')
  approveTask(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(transitionCommentSchema)) body: TransitionCommentDto,
  ) {
    return this.workflows.approveTask(id, body);
  }

  @Post('workflow-tasks/:id/reject')
  @RequirePermissions('WORKFLOW:TASK_REJECT')
  rejectTask(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(transitionCommentSchema)) body: TransitionCommentDto,
  ) {
    return this.workflows.rejectTask(id, body);
  }

  @Post('workflow-tasks/:id/rework')
  @RequirePermissions('WORKFLOW:TASK_REJECT')
  reworkTask(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(transitionCommentSchema)) body: TransitionCommentDto,
  ) {
    return this.workflows.reworkTask(id, body);
  }

  @Post('workflow-tasks/:id/delegate')
  @RequirePermissions('WORKFLOW:TASK_DELEGATE')
  delegate(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(delegateTaskSchema)) body: DelegateTaskDto,
  ) {
    return this.workflows.delegateTask(id, body);
  }

  @Post('workflow-tasks/:id/escalate')
  @RequirePermissions('WORKFLOW:TASK_ESCALATE')
  escalate(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(transitionCommentSchema)) body: TransitionCommentDto,
  ) {
    return this.workflows.escalateTask(id, body);
  }
}
