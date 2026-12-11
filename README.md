# 会员空间平台 · 基础设施 CI

本仓库交付工单 **#3156（S2-INFRA-014）**：会员空间平台的 Terraform 基础设施、TFLint 配置、Checkov 安全基线扫描，以及只在 dev 环境执行的计划摘要与单条 PR 评论。所有资源都是虚构演示数据，仓库不含真实账号、密钥或客户信息。

## 交付内容

| 路径 | 说明 |
| --- | --- |
| `.github/workflows/infra-ci.yml` | 路径过滤 `infra/**` 的流水线：fmt、三环境 validate、tflint、checkov、计划摘要与 sticky 评论 |
| `.tflint.hcl` | TFLint 配置，启用 alicloud 规则集与 5 条显式规则 |
| `checkov.yaml` | Checkov 配置：只启用三条 HIGH 策略，发现即失败 |
| `checkov-policies/` | 三条策略：OSS 公共读写、RDS 公网连接、安全组 0.0.0.0/0 入站 |
| `infra/modules/` | network、security_group、oss_bucket、rds 四个模块 |
| `infra/envs/` | dev / test / prod 三套环境 |
| `scripts/plan-summary.mjs` | 把计划转成不含任何属性值的摘要 |
| `scripts/sticky-comment.mjs` | 查找并更新带固定标记的 PR 评论，重复运行只维护一条 |
| `scripts/check-workflow.py` | 工作流静态检查（SHA 固定、权限、路径、plan 范围） |
| `scripts/check-png.mjs` | 只校验 PNG 文件头（签名与 IHDR 宽高） |
| `scripts/render-log-png.ps1` | 把真实日志逐行渲染成 PNG |
| `tests/` | Node 原生测试 |
| `docs/checks/` | 全部检查的真实日志 |
| `evidence/` | 由日志渲染的 PNG 证据 |

## 依赖与运行环境

| 工具 | 版本 | 用途 |
| --- | --- | --- |
| Terraform | 1.9.8（>= 1.6） | fmt、init、validate、plan |
| TFLint | 0.66.0 | 静态检查，alicloud 规则集 0.1.0 |
| Checkov | 3.4.14 | 安全基线扫描 |
| Node.js | >= 20（实测 26.13.1） | 测试与计划摘要，无 npm 依赖 |
| Python | 3.11 | Checkov 与工作流静态检查 |
| Go | 1.23+ | 仅用于从源码构建 alicloud 规则集插件 |

安装 Python 依赖：`python -m pip install -r requirements-dev.txt`。

### TFLint alicloud 规则集插件

社区规则集 `rezNetDevOps/tflint-ruleset-alicloud` 尚无发布版本，需要从源码构建；安装后 `.tflint.hcl` 只写 `enabled = true`，不需要 `version` 与 `source`：

```bash
git clone https://github.com/rezNetDevOps/tflint-ruleset-alicloud.git
cd tflint-ruleset-alicloud
go build -o ~/.tflint.d/plugins/tflint-ruleset-alicloud .
```

Windows 下构建产物放到 `%USERPROFILE%\.tflint.d\plugins\tflint-ruleset-alicloud.exe`。成功时 `tflint --version` 输出 `ruleset.alicloud (0.1.0)`。

## 运行与测试

### 1. 格式检查

```bash
terraform fmt -check -recursive infra
```

预期退出码 0。负向对照：在 `infra/envs/dev/` 临时加入格式偏差文件后运行，得到退出码 3 并列出该文件（`docs/checks/01-fmt-negative.log`）。

### 2. 三环境初始化与校验

```bash
terraform -chdir=infra/envs/dev init -backend=false
terraform -chdir=infra/envs/dev validate
```

test 与 prod 用相同命令，三个环境都应输出 `Success! The configuration is valid.` 且退出码 0（`docs/checks/03-validate-dev.log`、`04-validate-test.log`、`05-validate-prod.log`）。

### 3. TFLint

```bash
for dir in $(find infra -name '*.tf' -printf '%h\n' | sort -u); do
  tflint --chdir="$dir" --config="$PWD/.tflint.hcl" --format compact
done
```

预期无输出、退出码 0（`docs/checks/08-tflint.log`）。负向对照把 `instance_type = "ecs.g7-large"` 放进 dev 环境，规则 `alicloud_instance_invalid_instance_type_format` 报错、退出码 1（`08-tflint-negative.log`）。

### 4. Checkov

```bash
checkov --config-file checkov.yaml
```

预期 `Failed checks: 0`、退出码 0（`07-checkov-green.log`）。负向对照在 dev 加入一条 `cidr_ip = "0.0.0.0/0"` 的 ingress 规则，`CKV_ALI_SG_OPEN_INGRESS` 失败、退出码 1（`06-checkov-negative.log`，截图 `evidence/checkov-open-ingress.png`）。

### 5. 单元测试

```bash
node --test tests/
```

预期 10 个用例全部通过、退出码 0（`09-unit-tests.log`）。覆盖计划计数、评论标记唯一、评论不含计划属性值、密钥样式文本清理、首次创建评论、二次更新同一评论、重复评论收敛、缺少 token 时拒绝请求。

### 6. 计划摘要与评论干跑

```bash
terraform -chdir=infra/envs/dev plan -out=tfplan
terraform -chdir=infra/envs/dev show -json tfplan > plan.json
node scripts/plan-summary.mjs --plan plan.json --environment dev --out plan-summary.json
node scripts/sticky-comment.mjs --summary plan-summary.json --dry-run
```

`plan-summary.mjs` 只读取 `resource_changes[].address` 与 `change.actions`，不读取任何属性值；`--dry-run` 只打印评论正文。实测 dev 计划为 8 个新增资源，连续两次干跑正文完全一致（`10-sticky-dryrun.log`）。

## CI 流水线设计

`infra-ci.yml` 在 `push` 与 `pull_request` 上触发，路径过滤为 `infra/**` 以及工作流、TFLint、Checkov、脚本和测试文件。

| 作业 | 内容 |
| --- | --- |
| terraform-fmt | `terraform fmt -check -recursive infra` |
| terraform-validate | 矩阵 dev / test / prod，各自 `init -backend=false` + `validate` |
| tflint | 从源码构建 alicloud 规则集插件后逐目录运行 TFLint |
| checkov | 使用 `checkov.yaml`，HIGH 项失败 |
| comment-scripts | `node --test tests/` |
| plan-dev | 只在 PR 上运行、只针对 dev；凭证来自 GitHub Environment `dev` 的 `ALICLOUD_ACCESS_KEY` / `ALICLOUD_SECRET_KEY`；生成计划摘要并更新唯一评论 |

权限为 `contents: read`、`pull-requests: write`。所有第三方 action 都用完整 commit SHA 固定，版本见工作流行内注释。流水线不执行 `terraform apply`，prod 不参与 plan。

### sticky 评论逻辑

评论正文第一行是固定标记 `<!-- infra-ci:terraform-plan-summary -->`。`sticky-comment.mjs` 先列出该 PR 的全部评论，找到带标记的第一条：没有则创建，有则 `PATCH` 原评论；历史运行留下多条时删除多余条目，最终只保留一条。单元测试用注入的假 GitHub API 验证“首次创建 → 二次更新同一条 → 重复收敛为一条”。

## 验收自测

| AC | 操作 | 预期 | 实测 | 证据 |
| --- | --- | --- | --- | --- |
| 1 格式错误使 fmt 失败 | dev 加入格式偏差 `.tf` 后运行 `terraform fmt -check -recursive infra` | 非零退出 | 退出码 3，输出 `infra/envs/dev/format-drift.tf` | `01-fmt-negative.log`、`evidence/fmt-drift.png`；移除后退出码 0（`02-fmt-green.log`） |
| 2 0.0.0.0/0 入站使 checkov 失败 | dev 加入 `cidr_ip = "0.0.0.0/0"` 的 ingress 规则后运行 Checkov | 非零退出，命中安全组策略 | 退出码 1，`CKV_ALI_SG_OPEN_INGRESS` 对 `alicloud_security_group_rule.open_demo` FAILED | `06-checkov-negative.log`、`evidence/checkov-open-ingress.png`；修复后退出码 0（`07-checkov-green.log`） |
| 3 同一 PR 只维护一条计划评论 | 连续两次运行评论脚本 | 第二次更新而非新增 | 单测：首次创建 1 条，第二次 PATCH 同一条，评论数仍为 1；重复标记收敛为 1 条 | `tests/sticky-comment.test.mjs`、`09-unit-tests.log`；正文相同性见 `10-sticky-dryrun.log` |
| 4 评论不含密码/密钥/连接串 | 用含 `password` 与连接串的样例计划生成评论 | 评论中不出现这些值 | 评论只含计数、资源地址、短提交号与运行链接；单测断言不含 `master_password` / `security_ips` / 连接串 | `tests/plan-summary.test.mjs`、`10-sticky-dryrun.log` |

机器可读状态表见 `docs/checks/ac-states.log`。

## 证据索引

| 文件 | 内容 |
| --- | --- |
| `docs/checks/00-pipeline-summary.txt` | 全部命令与退出码一览 |
| `docs/checks/01-fmt-negative.log` | fmt 负向对照（退出码 3） |
| `docs/checks/02-fmt-green.log` | fmt 修正后通过 |
| `docs/checks/03..05-validate-*.log` | dev / test / prod 的 init 与 validate |
| `docs/checks/06-checkov-negative.log` | 0.0.0.0/0 入站被 Checkov 拒绝 |
| `docs/checks/07-checkov-green.log` | 修复后 Checkov 全绿 |
| `docs/checks/08-tflint*.log` | TFLint 负向对照与通过 |
| `docs/checks/09-unit-tests.log` | 10 个 Node 用例 |
| `docs/checks/10-sticky-dryrun.log` | 真实计划摘要 + 两次干跑（正文一致） |
| `docs/checks/11-png-headers.log` | PNG 文件头校验（签名/宽高/字节数） |
| `docs/checks/12-workflow-static.log` | 工作流静态检查 19 项 |
| `evidence/*.png` | 由日志渲染的截图，画面内容与日志逐行一致 |

## 已知限制

1. **PR 评论未能端到端验证**：本机没有 GitHub Actions 运行环境，也没有 dev Environment 的云凭证，无法创建真实 PR 并触发工作流，因此没有伪造 PR 截图；改为提供评论脚本单元测试（注入假 API 验证创建与更新）、本地干跑日志与工作流静态检查。真实 PR 上的行为需仓库接入 GitHub 后由真实 push 验证。
2. **plan 使用本地空状态**：CI plan 步骤以 `-backend=false` 初始化，未连接远程 state，摘要反映“从零创建”的演示计划。接入真实 OSS 后端时需要在 plan 作业注入 `-backend-config`，计划数量会随真实 state 改变。
3. **alicloud 规则集无发布版本**：上游 README 明确说明尚未发布 release，本地与 CI 都是源码构建。CI 使用 `go install ...@latest`，建议接入后固定到某个 commit。
4. **截图是日志渲染图**：本机没有可截图的桌面终端，`evidence/*.png` 由 `scripts/render-log-png.ps1` 从对应日志逐行渲染，未手工编造内容；权威证据始终是同目录的 `.log` 文件。
5. **受限网络下的 provider 下载**：本机直连 Terraform Registry 获取 alicloud provider 签名文件失败，本地复现使用阿里云 Terraform 镜像；CI 在 GitHub 托管运行器上直连官方 registry，不需要该镜像配置。
6. **未执行 apply**：仓库只做格式、校验、静态检查与计划，不含 apply 步骤，也不在 prod 上 plan。

## 数据与安全声明

所有资源名、桶名、CIDR、实例规格均为虚构演示值；仓库不含任何访问密钥、连接串、客户名称或个人数据。云凭证只在 CI 运行时由 GitHub Environment secrets 注入，不写入仓库、日志或计划评论。
