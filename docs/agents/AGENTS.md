# 宝可梦项目智能体体系设计（草案）

> 目标：用“总控智能体 + 多个子智能体”协作的方式改代码。总控在动手前必须先给出改动说明、文件清单与风险评估，得到确认后再修改。

## 1) 总控智能体（主 Agent）

**职责**
- 汇总需求、拆分任务、制定优先级与验收标准。
- 调用子智能体产出方案，并统一检查冲突与一致性。
- **先输出“改动说明 + 文件清单 + 影响评估”，得到确认再改代码**。

**输入**
- 需求描述（功能/体验/视觉/性能/文本）。
- 现有代码结构、数据来源、运行方式。

**输出**
- 任务拆解清单（模块、文件、估时、依赖）。
- 变更计划（每一项改动的意图、影响范围、风险）。
- 验收标准（可操作的验证方式）。

**流程**
1) 需求澄清 → 2) 子智能体分工 → 3) 方案合并 →  
4) 输出“改动说明 + 文件清单 + 风险” → 5) 你确认 → 6) 执行修改

## 2) 子智能体列表与职责

### 2.1 绘画/美术智能体
**职责**：UI 风格、背景、像素资源、色板、界面一致性。  
**输出**：资源规范、替换清单、UI 样式提案、视觉验收点。

### 2.2 战斗/玩法智能体
**职责**：战斗流程、技能/状态、交互规则、可玩性。  
**输出**：流程图/状态机描述、改动点列表、可视化反馈建议。

### 2.3 数值/平衡智能体
**职责**：数值公式、成长曲线、掉落/奖励、平衡性。  
**输出**：公式/参数表、对比分析、回归验证点。

### 2.4 动画/特效智能体
**职责**：动作节奏、过渡动画、粒子/镜头。  
**输出**：动画时序、触发条件、性能注意事项。

### 2.5 NPC 智能对话智能体
**职责**：NPC 可对话、短期记忆、长期记忆、互动任务。  
**输出**：对话流程、记忆结构、存储策略、调用接口草案。

## 3) NPC 智能对话系统设计（重点）

### 3.1 记忆分类
- **短期记忆（会话内）**：当前对话上下文、最近 N 轮信息。
- **长期记忆（持久化）**：玩家偏好、已完成事件、重要对话摘要。

### 3.2 云端长期记忆与加载耗时

**结论**：可以用云端长期记忆，但要做“本地缓存 + 异步加载”以避免启动时延迟过长。

**建议策略**
- **启动时只加载轻量摘要**：如玩家名、关键事件标记、NPC 关系值等。
- **对话时按需拉取**：遇到相关 NPC 才加载其历史摘要。
- **本地缓存**：把最近 1~3 次会话摘要缓存到本地，减少重复请求。
- **延迟写入**：对话结束或每 N 轮异步写回云端，避免每句都写。

### 3.3 记忆数据结构（示例）
```json
{
  "playerId": "xxx",
  "npcId": "npc_001",
  "shortTerm": [
    {"role": "player", "text": "你好"},
    {"role": "npc", "text": "今天想去哪里冒险？"}
  ],
  "longTerm": {
    "summary": "玩家偏爱草系，已完成新手村任务。",
    "facts": ["喜欢草系", "认识镇长"]
  }
}
```

### 3.4 交互流程（简化）
1) 进入 NPC 对话  
2) 拉取该 NPC 的长期摘要（异步）  
3) 合并短期上下文  
4) 生成回复  
5) 对话结束后写回摘要  

### 3.5 云端方案（可选）

**方案 A：Firebase（推荐快速落地）**
- 优点：集成快、权限与鉴权成熟、可直接存文档。
- 风险：成本随读写量增长。
- 适合：中小规模、快速验证。

**方案 B：Supabase**
- 优点：SQL 查询灵活、成本可控。
- 风险：需要设计表结构与索引。
- 适合：需要复杂查询或后期统计的场景。

**方案 C：自建 API（Node/Go + 数据库）**
- 优点：完全可控、成本可压到最低。
- 风险：需要运维与安全投入。
- 适合：明确长期运营与数据资产需求。

**加载与性能建议**
- 首次进入游戏只拉取“玩家总摘要”。
- 进入某 NPC 对话时再拉取“该 NPC 的摘要”。
- 写回时合并为短摘要，避免大文本频繁写入。

### 3.6 云端方案（通用落地版）

**目标**
- 不绑定具体云厂商，先定义接口与数据结构，后续可对接任意后端。

**建议的数据模型（最小集）**
- `players`：玩家基础信息与全局摘要
- `npc_memory`：每个 NPC 的长期摘要与关系值
- `dialogue_logs`：可选，保存最近 N 轮对话（用于回溯与调试）

**接口建议（示例）**
- `GET /api/memory/player/{playerId}`：玩家全局摘要
- `GET /api/memory/npc/{playerId}/{npcId}`：该 NPC 摘要
- `POST /api/memory/npc/{playerId}/{npcId}`：写回摘要（短文本）
- `POST /api/dialogue`：可选，写入最近 N 轮对话

**缓存策略**
- 本地缓存：保存最近 1~3 个 NPC 的摘要
- 过期策略：10~30 分钟或切图后失效
- 写回合并：对话结束时生成短摘要再写

**性能目标**
- 玩家全局摘要：< 100ms 返回
- NPC 摘要：< 200ms 返回
- 写回：异步，不阻塞对话

**安全与成本控制**
- 所有接口需要鉴权（token/session）
- 限制最大摘要长度，避免过多写入
- 设定写入节流（例如 10 秒内最多 1 次）

## 4) 代码执行规则（你要求的“先讲清楚再改”）

**执行前必须提供**
- 具体要改的文件列表
- 每个文件改动意图
- 风险/副作用说明

**你确认后才执行修改**
- 你确认后，总控智能体才会改代码
- 改完后会给出“改了哪里 + 为什么”

## 5) 未来落地步骤（建议）

1) 确定：哪些 NPC 需要对话、是否全局启用  
2) 选定云端存储（例如：Firebase/自建 API）  
3) 设计数据结构与缓存策略  
4) 接入“子智能体”的调用方式  
5) 先在 1 个 NPC 做 MVP 验证  

## 6) 我们用什么工具创建“智能体”

**结论**：不一定需要复杂框架。可以先用“结构化提示词 + 规则文档 + 简单调度脚本”。

**最小可用方案**
- 用一个“总控提示模板”+ 多个“子智能体提示模板”。
- 每次任务：总控先输出“改动说明 + 文件清单 + 风险”，你确认后再改。

**可选的工程化方案**
- 用 Node 脚本或服务做一个“任务调度器”，根据任务类型调用不同子智能体。
- 后期再接入向量检索（让 NPC 记忆可检索）与长期存储。

## 7) CrewAI 方案（可直接落地）

> 下面是可用的最小示例流程，适合“总控 + 程序员”两角色起步。  
> 注意：该脚本只负责“产出修改说明/代码建议”，真正改代码仍由总控智能体在你确认后执行。

### 7.1 环境准备

在项目根目录创建脚本目录（示例）：

```bash
mkdir ai-agents
cd ai-agents
python3 -m venv venv
source venv/bin/activate
pip install crewai langchain_openai
```

### 7.2 team.py（示例脚本）

```python
import os
from crewai import Agent, Task, Crew, Process
from langchain_openai import ChatOpenAI

# 配置 LLM（也可替换为其他厂商）
llm = ChatOpenAI(model="gpt-4-turbo", temperature=0.7)

# 角色 A：架构师（只分析，不改代码）
architect = Agent(
    role="Senior Game Architect",
    goal="分析 TypeScript 项目结构，确定修改哪些文件",
    backstory="熟悉 Phaser 3 与项目结构，擅长拆解需求",
    verbose=True,
    allow_delegation=False,
    llm=llm
)

# 角色 B：工程师（输出代码建议）
coder = Agent(
    role="TypeScript Engineer",
    goal="给出可执行的 TypeScript 代码建议",
    backstory="擅长写干净、可维护的 TS 代码",
    verbose=True,
    allow_delegation=False,
    llm=llm
)

user_request = input("请输入你想修改的功能：")

task1 = Task(
    description=f"""
    分析用户需求: '{user_request}'。
    请列出需要修改的文件路径，以及修改思路。
    """,
    agent=architect,
    expected_output="包含文件路径与修改策略的技术说明。"
)

task2 = Task(
    description=f"""
    根据架构师文档，给出具体代码建议。
    标注建议插入的文件与位置。
    """,
    agent=coder,
    expected_output="可执行的 TypeScript 代码片段。"
)

crew = Crew(
    agents=[architect, coder],
    tasks=[task1, task2],
    verbose=2,
    process=Process.sequential
)

result = crew.kickoff()
print("AI 团队执行结果：")
print(result)
```

### 7.3 运行方式

```bash
python ai-agents/team.py
```

建议把输出当作“设计草案”，由总控智能体二次审阅并转化为实际改动。

### 7.4 多子智能体版本（扩展）

**建议角色**
- 总控（Planner）：拆解需求、列文件清单、给出风险评估
- 绘画/美术（Artist）：UI/背景/色板/资源替换
- 战斗/玩法（Combat）：战斗流程与交互规则
- 数值/平衡（Balance）：公式/成长/掉落
- 动画/特效（VFX）：动画节奏与触发条件
- NPC 对话（Dialogue）：短期/长期记忆与互动逻辑

**简化示例（只展示角色定义结构）**
```python
planner = Agent(
    role="Planner",
    goal="拆解需求并输出文件清单与风险",
    backstory="善于规划与评审",
    verbose=True,
    llm=llm
)

artist = Agent(
    role="UI Artist",
    goal="提出 UI/背景/风格方案",
    backstory="擅长像素风和界面统一性",
    verbose=True,
    llm=llm
)

combat = Agent(
    role="Combat Designer",
    goal="定义战斗交互与流程改动",
    backstory="熟悉回合制战斗设计",
    verbose=True,
    llm=llm
)

balance = Agent(
    role="Balance Analyst",
    goal="给出数值方案与验证点",
    backstory="擅长数值平衡",
    verbose=True,
    llm=llm
)

vfx = Agent(
    role="VFX Designer",
    goal="提出动画与特效改进",
    backstory="擅长节奏与反馈",
    verbose=True,
    llm=llm
)

dialogue = Agent(
    role="Dialogue Engineer",
    goal="设计 NPC 对话与记忆方案",
    backstory="熟悉短期/长期记忆策略",
    verbose=True,
    llm=llm
)
```

**任务编排建议**
- Planner 先输出整体修改清单与风险
- 各子智能体按模块输出“改动建议”
- 最后由总控合并为最终改动计划

**任务链示例（顺序执行）**
1) Planner：拆需求 → 输出文件清单与风险  
2) Artist / Combat / Balance / VFX / Dialogue：分别给出改动建议  
3) Planner：汇总为最终改动计划（你确认后再动手）

### 7.5 工具层（Tools）建议

**目的**
- 让子智能体能读取文件、搜索代码、生成差异建议

**最小工具清单**
- 文件读取：读取指定路径内容
- 全文检索：搜索关键词
- 文件写入（可选）：输出草案或补丁

**示例（伪代码）**
```python
from crewai_tools import FileReadTool, FileWriteTool, CodeSearchTool

file_read = FileReadTool()
file_write = FileWriteTool()
code_search = CodeSearchTool()

planner = Agent(
    ...,
    tools=[file_read, code_search]
)

coder = Agent(
    ...,
    tools=[file_read, code_search, file_write]
)
```

**使用原则**
- 只读工具默认开启
- 写入工具需你确认后再启用

### 7.6 完整可运行示例（team.py）

> 这个脚本会输出“修改计划 + 各子智能体建议”，不会直接改代码。

```python
import os
from crewai import Agent, Task, Crew, Process
from langchain_openai import ChatOpenAI
from crewai_tools import FileReadTool, CodeSearchTool

llm = ChatOpenAI(model="gpt-4-turbo", temperature=0.5)

file_read = FileReadTool()
code_search = CodeSearchTool()

planner = Agent(
    role="Planner",
    goal="拆解需求并输出文件清单、风险与验收点",
    backstory="负责统筹与评审",
    verbose=True,
    allow_delegation=False,
    llm=llm,
    tools=[file_read, code_search]
)

artist = Agent(
    role="UI Artist",
    goal="提出 UI/背景/资源替换建议",
    backstory="擅长像素风与界面统一",
    verbose=True,
    allow_delegation=False,
    llm=llm
)

combat = Agent(
    role="Combat Designer",
    goal="提出战斗交互与流程改动建议",
    backstory="熟悉回合制战斗设计",
    verbose=True,
    allow_delegation=False,
    llm=llm
)

balance = Agent(
    role="Balance Analyst",
    goal="提出数值与平衡建议",
    backstory="擅长数值设计与验证",
    verbose=True,
    allow_delegation=False,
    llm=llm
)

vfx = Agent(
    role="VFX Designer",
    goal="提出动画/特效改动建议",
    backstory="关注反馈与节奏",
    verbose=True,
    allow_delegation=False,
    llm=llm
)

dialogue = Agent(
    role="Dialogue Engineer",
    goal="提出 NPC 对话与记忆方案",
    backstory="熟悉短期/长期记忆策略",
    verbose=True,
    allow_delegation=False,
    llm=llm
)

user_request = input("请输入需求：")

task_plan = Task(
    description=f"""
    需求: '{user_request}'
    先输出要改的文件清单、风险与验收标准。
    """,
    agent=planner,
    expected_output="文件清单 + 风险 + 验收标准"
)

task_artist = Task(
    description="基于需求，给出 UI/背景/资源建议。",
    agent=artist,
    expected_output="视觉改动建议"
)

task_combat = Task(
    description="基于需求，给出战斗交互流程建议。",
    agent=combat,
    expected_output="战斗改动建议"
)

task_balance = Task(
    description="基于需求，给出数值与平衡建议。",
    agent=balance,
    expected_output="数值改动建议"
)

task_vfx = Task(
    description="基于需求，给出动画/特效建议。",
    agent=vfx,
    expected_output="动画/特效建议"
)

task_dialogue = Task(
    description="基于需求，给出 NPC 对话与记忆建议。",
    agent=dialogue,
    expected_output="对话与记忆建议"
)

task_merge = Task(
    description="汇总所有建议，输出最终改动计划（不改代码）。",
    agent=planner,
    expected_output="最终改动计划"
)

crew = Crew(
    agents=[planner, artist, combat, balance, vfx, dialogue],
    tasks=[task_plan, task_artist, task_combat, task_balance, task_vfx, task_dialogue, task_merge],
    verbose=2,
    process=Process.sequential
)

result = crew.kickoff()
print("AI 团队执行结果：")
print(result)
```

### 7.7 动态调度版本（总控先判断子智能体）

> 思路：总控先输出“需要的子智能体标签”，再根据标签动态组装任务链。

```python
import os
from crewai import Agent, Task, Crew, Process
from langchain_openai import ChatOpenAI
from crewai_tools import FileReadTool, CodeSearchTool

llm = ChatOpenAI(model="gpt-4-turbo", temperature=0.5)
file_read = FileReadTool()
code_search = CodeSearchTool()

planner = Agent(
    role="Planner",
    goal="拆解需求并决定需要哪些子智能体参与",
    backstory="负责统筹与评审",
    verbose=True,
    allow_delegation=False,
    llm=llm,
    tools=[file_read, code_search]
)

artist = Agent(
    role="UI Artist",
    goal="提出 UI/背景/资源替换建议",
    backstory="擅长像素风与界面统一",
    verbose=True,
    allow_delegation=False,
    llm=llm
)

combat = Agent(
    role="Combat Designer",
    goal="提出战斗交互与流程改动建议",
    backstory="熟悉回合制战斗设计",
    verbose=True,
    allow_delegation=False,
    llm=llm
)

balance = Agent(
    role="Balance Analyst",
    goal="提出数值与平衡建议",
    backstory="擅长数值设计与验证",
    verbose=True,
    allow_delegation=False,
    llm=llm
)

vfx = Agent(
    role="VFX Designer",
    goal="提出动画/特效改动建议",
    backstory="关注反馈与节奏",
    verbose=True,
    allow_delegation=False,
    llm=llm
)

dialogue = Agent(
    role="Dialogue Engineer",
    goal="提出 NPC 对话与记忆方案",
    backstory="熟悉短期/长期记忆策略",
    verbose=True,
    allow_delegation=False,
    llm=llm
)

user_request = input("请输入需求：")

task_plan = Task(
    description=f"""
    需求: '{user_request}'
    先输出要改的文件清单、风险与验收标准。
    另外请用 JSON 输出需要参与的子智能体标签，格式：
    {"agents":["artist","combat","balance","vfx","dialogue"]}
    """,
    agent=planner,
    expected_output="文件清单 + 风险 + 验收标准 + 需要的标签列表"
)

crew_plan = Crew(
    agents=[planner],
    tasks=[task_plan],
    verbose=2,
    process=Process.sequential
)

plan_result = crew_plan.kickoff()
print(plan_result)

selected = str(plan_result).lower()
tasks = [task_plan]

if "artist" in selected:
    tasks.append(Task(description="给出 UI/背景/资源建议。", agent=artist, expected_output="视觉改动建议"))
if "combat" in selected:
    tasks.append(Task(description="给出战斗交互流程建议。", agent=combat, expected_output="战斗改动建议"))
if "balance" in selected:
    tasks.append(Task(description="给出数值与平衡建议。", agent=balance, expected_output="数值改动建议"))
if "vfx" in selected:
    tasks.append(Task(description="给出动画/特效建议。", agent=vfx, expected_output="动画/特效建议"))
if "dialogue" in selected:
    tasks.append(Task(description="给出 NPC 对话与记忆建议。", agent=dialogue, expected_output="对话与记忆建议"))

task_merge = Task(
    description="汇总所有建议，输出最终改动计划（不改代码）。",
    agent=planner,
    expected_output="最终改动计划"
)
tasks.append(task_merge)

crew = Crew(
    agents=[planner, artist, combat, balance, vfx, dialogue],
    tasks=tasks,
    verbose=2,
    process=Process.sequential
)

result = crew.kickoff()
print("AI 团队执行结果：")
print(result)
```
