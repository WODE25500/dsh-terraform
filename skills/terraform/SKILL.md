---
name: terraform
description: "Use when the user wants to work with Terraform / OpenTofu infrastructure as code: 'plan my changes', 'apply this config', 'what resources exist', 'show state', 'get outputs', 'validate'. Drives the terraform CLI through the tf_* tools."
---

# terraform：基础设施即代码

通过 Terraform 管理基础设施（云资源/VPC/容器等）。本技能通过 dsh-terraform 插件的 8 个 `tf_*` 工具驱动。

## 工具速查

| 工具 | 行为 | 安全 |
|---|---|---|
| `tf_init` | 初始化工作目录（下载 provider） | 🟡 写 .terraform |
| `tf_plan` | 显示执行计划（创建/修改/销毁） | 🔵 只读 |
| `tf_validate` | 校验配置语法 | 🔵 只读 |
| `tf_state` | 查看 state（list/show） | 🔵 只读 |
| `tf_output` | 查询模块输出（IP/DNS 等） | 🔵 只读 |
| `tf_show` | 查看 state 或已保存 plan | 🔵 只读 |
| `tf_apply` | 应用计划（**改基础设施，必须确认**） | 🔴 确认 |
| `tf_destroy` | 销毁资源（**删除，必须确认**） | 🔴 确认 |

## 常用流程

```text
# 1. 初始化（新检出）
tf_init workdir=./infra

# 2. 验证 + 计划（只读）
tf_validate workdir=./infra
tf_plan workdir=./infra

# 3. 应用（确认后）
tf_apply workdir=./infra planFile=tfplan

# 4. 查询
tf_output workdir=./infra
tf_state workdir=./infra action=list
```

## 注意事项

- **plan 的 exit code 2 = 有变更**（`-detailed-exitcode`），工具会标注。
- 生产环境建议 `plan -out=tfplan` 后再 `apply tfplan`（可复现、可审阅）。
- **apply/destroy 是红线**：改变真实基础设施，执行前必须向用户确认。
- 多环境（dev/prod）注意 `workdir` 与 backend 配置，别在错误环境 apply。
- 首次运行需要 provider 下载（联网）；离线环境先 `tf_init` 缓存。
