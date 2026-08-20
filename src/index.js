// dsh-terraform — HashiCorp Terraform integration for DeepSeek Harness.
//
// Exposes terraform to the dsh agent: plan/diff/apply gates, state inspection,
// output querying and resource listing. Read-only commands (plan -detailed-exitcode,
// state list, output -json, show) dominate; apply is a confirmed write. All calls
// run through the dsh shell executor so approval policies apply.

import Schema from '@deepseek-ai/schemastery'
import { defineTool } from '@deepseek-ai/dsh-tools'

export const name = 'terraform'

export const inject = ['tools', 'shell']

export const Config = Schema.object({
  terraformPath: Schema.string()
    .default('terraform')
    .description('Path to terraform (default: terraform on PATH)'),
  workdir: Schema.string()
    .description('Default working directory containing the Terraform config'),
  timeoutMs: Schema.number()
    .default(120_000)
    .description('Per-call timeout in ms (plans can be slow)'),
})

function buildCommand(config, args, extra = []) {
  const parts = [config.terraformPath || 'terraform']
  parts.push(...extra)
  return parts.join(' ')
}

function renderOutput(_args, value) {
  return [{ type: 'text', text: value }]
}

export function apply(ctx, config = {}) {
  const shell = ctx.shell
  const wd = (a) => a.workdir || config.workdir || '.'

  const tools = [
    {
      name: 'tf_init',
      description:
        'Initialize a Terraform working directory (download providers, set up backend). Required before plan/apply on a fresh checkout.',
      parameters: {
        workdir: { type: 'string', description: 'Directory containing main.tf' },
        upgrade: { type: 'boolean', description: 'Upgrade provider plugins to latest allowed versions' },
      },
      build: (a) => buildCommand(config, a, ['init', a.upgrade ? '-upgrade' : '']),
      workdirOf: wd,
    },
    {
      name: 'tf_plan',
      description:
        'Show the execution plan: what terraform will create/modify/destroy. Read-only (writes a plan file only when outFile is set).',
      parameters: {
        workdir: { type: 'string', description: 'Directory containing main.tf' },
        outFile: { type: 'string', description: 'Write the plan to this file for later tf_apply' },
        destroy: { type: 'boolean', description: 'Plan a destroy of all resources' },
        target: { type: 'string', description: 'Limit planning to this resource address' },
        detailedExitcode: { type: 'boolean', description: 'Return 2 when there are changes (default true)' },
      },
      build: (a) => {
        const extra = ['plan']
        if (a.outFile) extra.push('-out', a.outFile)
        if (a.destroy) extra.push('-destroy')
        if (a.target) extra.push('-target', a.target)
        if (a.detailedExitcode !== false) extra.push('-detailed-exitcode')
        return buildCommand(config, a, extra)
      },
      workdirOf: wd,
    },
    {
      name: 'tf_apply',
      description:
        'Apply the Terraform plan — this CREATES/MODIFIES/DESTROYS infrastructure. Always confirm with the user first.',
      parameters: {
        workdir: { type: 'string', description: 'Directory containing main.tf' },
        planFile: { type: 'string', description: 'Apply a previously saved plan file (safer than live plan)' },
        autoApprove: { type: 'boolean', description: 'Skip interactive approval (-auto-approve)' },
        target: { type: 'string', description: 'Limit apply to this resource address' },
      },
      build: (a) => {
        const extra = ['apply']
        if (a.planFile) extra.push(a.planFile)
        if (a.autoApprove) extra.push('-auto-approve')
        if (a.target) extra.push('-target', a.target)
        return buildCommand(config, a, extra)
      },
      workdirOf: wd,
    },
    {
      name: 'tf_destroy',
      description:
        'Destroy all (or targeted) managed infrastructure. This DELETES resources — always confirm with the user first.',
      parameters: {
        workdir: { type: 'string', description: 'Directory containing main.tf' },
        autoApprove: { type: 'boolean', description: 'Skip interactive approval' },
        target: { type: 'string', description: 'Limit destroy to this resource address' },
      },
      build: (a) => {
        const extra = ['destroy']
        if (a.autoApprove) extra.push('-auto-approve')
        if (a.target) extra.push('-target', a.target)
        return buildCommand(config, a, extra)
      },
      workdirOf: wd,
    },
    {
      name: 'tf_state',
      description:
        'Inspect Terraform state: list resources, or show one resource\'s attributes as JSON. Read-only.',
      parameters: {
        workdir: { type: 'string', description: 'Directory with the state' },
        action: { type: 'string', enum: ['list', 'show'], description: 'list = all resources; show = one resource JSON' },
        resource: { type: 'string', description: 'Resource address for show, e.g. aws_instance.web' },
      },
      build: (a) => {
        const extra = ['state']
        if (a.action === 'show') {
          extra.push('show', '-json', a.resource || '')
        } else {
          extra.push('list')
        }
        return buildCommand(config, a, extra)
      },
      workdirOf: wd,
    },
    {
      name: 'tf_output',
      description:
        'Query Terraform module outputs as JSON (e.g. instance IPs, DNS names). Read-only.',
      parameters: {
        workdir: { type: 'string', description: 'Directory with the state' },
        name: { type: 'string', description: 'Specific output name (omit for all)' },
      },
      build: (a) => {
        const extra = ['output', '-json']
        if (a.name) extra.push(a.name)
        return buildCommand(config, a, extra)
      },
      workdirOf: wd,
    },
    {
      name: 'tf_show',
      description:
        'Show the current state or a saved plan as human-readable or JSON. Read-only.',
      parameters: {
        workdir: { type: 'string', description: 'Directory' },
        planFile: { type: 'string', description: 'Saved plan file to inspect (default: current state)' },
        json: { type: 'boolean', description: 'JSON output' },
      },
      build: (a) => {
        const extra = ['show']
        if (a.json) extra.push('-json')
        if (a.planFile) extra.push(a.planFile)
        return buildCommand(config, a, extra)
      },
      workdirOf: wd,
    },
    {
      name: 'tf_validate',
      description:
        'Validate the Terraform configuration files (syntax + internal consistency). Read-only, fast.',
      parameters: {
        workdir: { type: 'string', description: 'Directory containing main.tf' },
      },
      build: (a) => buildCommand(config, a, ['validate']),
      workdirOf: wd,
    },
  ]

  for (const t of tools) {
    ctx.tools.register(
      defineTool({
        name: t.name,
        description: t.description,
        parameters: t.parameters,
        output: { schema: { type: 'string' }, render: renderOutput },
        async execute(args, exec) {
          const command = t.build(args || {})
          const workdir = t.workdirOf(args || {})
          try {
            const result = await shell.run({
              command,
              workdir,
              timeoutMs: config.timeoutMs,
              signal: exec?.signal,
            })
            const status = result?.exitCode ?? 'signal'
            const stdout = typeof result?.stdout === 'string' ? result.stdout : ''
            const stderr = typeof result?.stderr === 'string' ? result.stderr : ''
            const tail = [stdout, stderr].filter(Boolean).join('\n').trim()
            // terraform plan -detailed-exitcode returns 2 when there are changes
            const note = status === 2 ? ' (exit 2 = changes planned)' : ''
            return [`[terraform ${t.name}] exit=${status}${note}`, tail ? tail.slice(0, 60_000) : '(no output)'].join('\n')
          } catch (err) {
            return `[terraform ${t.name}] command failed: ${err?.message || String(err)}`
          }
        },
      }),
    )
  }

  ctx.logger?.info?.('[dsh-terraform] registered 8 terraform tools (init/plan/apply/destroy/state/output/show/validate)')
}
