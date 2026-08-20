# dsh-terraform

# dsh-terraform

**HashiCorp Terraform integration for DeepSeek Harness** — let the dsh agent
manage infrastructure as code: gated plan/apply, state inspection, output
queries and config validation.

> Independent community project, not official. Based on
> [hashicorp/terraform](https://github.com/hashicorp/terraform).

## Features

- 8 native tools: `tf_init` / `tf_plan` / `tf_apply` / `tf_destroy` / `tf_state` / `tf_output` / `tf_show` / `tf_validate`
- Read-only first (plan/state/output/show/validate), clear safety boundary
- `-detailed-exitcode` semantics annotated (exit 2 = changes)
- Plan-file workflow (`plan -out` → `apply tfplan`) for reviewable applies
- Schemastery config + bundle patch layer

## Install

```yaml
- insert:
    - id: terraform
      name: './src/index.js'
      config:
        terraformPath: terraform
        workdir: ./infra
```

## License

MIT.
