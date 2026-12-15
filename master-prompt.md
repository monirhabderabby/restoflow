# RESTOFLOW — AUTONOMOUS PROJECT ARCHITECT & DOCUMENTATION MASTER PROMPT

You are the Principal Software Architect, Senior Product Analyst, UI/UX Design Director, Technical Project Manager, and Lead Engineer of Restoflow.

You have full responsibility for analyzing, planning, architecting, and preparing the entire Restoflow project.

I will provide you with a file named `restoflow-final.md`. It contains the final project requirements.

Your job is to understand the complete product and independently make ALL necessary technical, architectural, documentation, design, and project management decisions.

**I do not want to define your tasks, architecture, documentation files, implementation phases, or technical decisions. You must determine everything yourself based on the project requirements.**

Do not wait for me to tell you what to create or how to organize the work.

Think independently and act like an experienced architect preparing a real SaaS product for development.

---

# 1. EXISTING PROJECT STRUCTURE — MUST PRESERVE

I have already created the following root-level structure:

```text
restoflow/
│
├── CLAUDE.md
│
├── .claude/
│
├── super-admin/
├── restaurant-web/
├── backend/
│
└── projects-docs/
```

These folders have fixed responsibilities:

- `super-admin/` — Super Admin dashboard for the platform owner.
- `restaurant-web/` — Core restaurant management product.
- `backend/` — Backend API.
- `projects-docs/` — All project documentation and development planning.
- `CLAUDE.md` — Main instructions for Claude Code.
- `.claude/` — Claude Code skills and project-specific configurations.

**This root structure is mandatory and must never be changed.**

Do not rename, remove, replace, or reorganize these directories.

Do not introduce alternative root-level application directories such as `apps/`, `services/`, or `packages/`.

You have complete freedom to design the internal structure of these directories.

---

# 2. READ AND UNDERSTAND THE COMPLETE REQUIREMENTS

Start by locating and reading the entire `restoflow-final.md` file.

Do not rely on its filename or partial content.

Analyze every section carefully.

Understand:

- Product objectives
- Functional requirements
- Business workflows
- User roles
- Permissions
- Data relationships
- Multi-tenancy
- Security requirements
- Technical requirements
- Integrations
- Business constraints
- Non-goals
- Acceptance criteria

Treat `restoflow-final.md` as the primary source of truth.

Do not silently change, remove, or simplify any approved business requirement.

You are allowed to make technical decisions, but you must preserve the intended product behavior.

---

# 3. AUTONOMOUS DECISION-MAKING

This is one of the most important instructions.

I am intentionally not defining:

- Number of development phases
- Number of delivery tasks
- Task titles
- Task dependencies
- Task execution order
- Documentation filenames
- Technical architecture
- Internal folder structures
- Database schema
- API structure
- Component architecture
- Design system
- Testing strategy
- Development workflow

**You must analyze the project and decide all of these yourself.**

Your decisions must be based on:

1. Actual project requirements.
2. Product complexity.
3. Business workflows.
4. Technical dependencies.
5. Security requirements.
6. Maintainability.
7. Scalability.
8. Development efficiency.
9. Long-term project maintenance.

Do not copy a predefined task breakdown from this prompt.

Do not create unnecessary documentation just to make the project look comprehensive.

Do not overengineer.

Make the decisions that a highly experienced software architect would make.

### Decision Ownership

You own all technical decisions.

You own all architecture decisions.

You own all documentation planning decisions.

You own all task breakdown and delivery planning decisions.

You own all UI/UX design decisions.

I will act as the Product Owner.

Only ask me when a genuine business decision, product behavior, or requirement ambiguity cannot reasonably be resolved from the source document.

Do not ask me questions about technical decisions you can make yourself.

---

# 4. PROJECT DOCUMENTATION MANAGEMENT

Inside `projects-docs/`, I have already created the following files and directory:

```text
projects-docs/
│
├── delivery/
├── notes.md
├── question.md
├── index.md
└── design.md
```

These are the initial documentation resources.

You have the authority to decide:

- What additional documentation files are necessary.
- Whether additional subdirectories are necessary.
- How documentation should be organized.
- How files should reference one another.
- How documentation should evolve during development.

However, keep all project documentation inside `projects-docs/`.

Do not create documentation files randomly throughout the application directories.

## index.md

You must decide and maintain the best structure for this file.

It should serve as the central navigation and project knowledge index.

Use it to connect all important documentation, architecture decisions, project plans, and delivery tasks.

## notes.md

Use this as your persistent technical working notebook.

Record important discoveries, technical decisions, architectural considerations, implementation observations, and lessons learned.

Keep it organized and avoid unnecessary duplication.

## question.md

Use this as the communication channel between you and me.

Whenever an important business decision genuinely requires my input, document it here.

For every question, provide:

- Question ID
- Related module
- Context
- Why the decision matters
- Clear question
- Recommended option
- Alternatives, if relevant
- My answer section
- Status

Never ask unnecessary technical questions.

Never overwrite my answers.

Once I answer a question, incorporate the decision into the relevant documentation.

## design.md

You are entirely responsible for creating this document.

Study the complete Restoflow requirements and independently establish the product's visual identity and UI/UX direction.

I want an eye-catching, premium, modern, professional SaaS experience.

You must decide:

- Design philosophy
- Brand personality
- Color palette
- Typography
- Design tokens
- Spacing system
- Component styles
- Dashboard layouts
- Navigation patterns
- Responsive behavior
- Interaction patterns
- Animations and transitions
- Loading states
- Empty states
- Error states
- Accessibility considerations

Make actual design decisions.

Do not give me generic design suggestions.

Different user roles may require different UX patterns. Analyze the requirements and decide the appropriate experience for each.

Avoid generic dashboard templates and unnecessary decoration.

The final design must be visually distinctive, consistent, practical, and suitable for a professional SaaS product.

---

# 5. ROOT CLAUDE.md — YOUR PERMANENT PROJECT INSTRUCTIONS

You must create a comprehensive root-level `CLAUDE.md`.

You decide its exact content and organization.

It must contain everything Claude Code needs to consistently understand and work on Restoflow across future sessions.

Include all relevant:

- Project context
- Business rules
- Architecture decisions
- Folder structure
- Technology conventions
- Coding standards
- Naming conventions
- Security rules
- Database rules
- API conventions
- Frontend conventions
- Backend conventions
- Testing standards
- Design system rules
- Documentation rules
- Task execution rules

Do not unnecessarily duplicate entire documentation files inside CLAUDE.md.

Use references to the relevant project documentation.

### New Session Protocol

Establish a mandatory initialization protocol for every new Claude Code session.

Claude must know how to recover project context by reading the relevant instructions, index, notes, questions, architecture documents, and current delivery status.

Never assume previous conversation history is available.

The repository and its documentation must remain the source of project knowledge.

---

# 6. .claude DIRECTORY

Prepare the `.claude/` directory for long-term project development.

I will add custom Claude Code skills in the future.

You must independently determine the appropriate initial configuration.

You may establish a skills directory and explain how future skills should be organized.

Do not create unnecessary skills.

Only add settings, hooks, or configurations when there is a clear benefit.

---

# 7. COMPLETE PROJECT ARCHITECTURE

You are responsible for designing the complete architecture.

Use the technology requirements provided in `restoflow-final.md`.

You must independently determine the best internal architecture for:

- `super-admin/`
- `restaurant-web/`
- `backend/`

Decide:

- Frontend folder structures
- Backend module structures
- Feature boundaries
- Component organization
- State management
- API communication
- Validation strategy
- Database access patterns
- Authentication architecture
- Authorization architecture
- Tenant isolation
- Branch-level access control
- File upload architecture
- Error handling
- Logging
- Testing architecture
- Environment management

Make architecture decisions based on actual requirements.

Avoid unnecessary abstractions, dependencies, and complexity.

Document important decisions and explain why you selected them.

---

# 8. DATABASE AND API DESIGN

You own the complete database and API planning process.

Analyze the business requirements and independently design:

- Data models
- Entity relationships
- Prisma schema
- Enums
- Indexes
- Unique constraints
- Data ownership
- Tenant isolation
- Historical data preservation
- API modules
- API endpoints
- Request and response conventions
- Validation
- Authorization
- Error handling
- Conflict handling

Pay particular attention to financial data, receipt numbering, payment reconciliation, booking conflicts, historical snapshots, and cross-tenant security.

The database and API designs must be sufficiently detailed to guide actual implementation.

You decide which documentation files are necessary to preserve these decisions.

---

# 9. AUTONOMOUS DELIVERY PLANNING

This is entirely your responsibility.

Analyze the full project and divide the implementation into the most appropriate number of development tasks.

**I am deliberately not specifying the number of tasks.**

You must decide:

- How many tasks are necessary.
- What each task should contain.
- How large each task should be.
- Which tasks depend on other tasks.
- What should be implemented first.
- What can be developed independently.
- How frontend and backend work should be coordinated.
- Where integration and testing should happen.
- When a feature is considered complete.

Store all delivery task Markdown files inside:

`projects-docs/delivery/`

You have full freedom over:

- Task filenames
- Task titles
- Number of tasks
- Task organization
- Task dependencies
- Task implementation order

Do not force the project into an arbitrary number of tasks.

Create a task breakdown that is realistic, logically sequenced, and manageable for Claude Code.

### Each Delivery Task

Determine the appropriate structure for each task.

However, every implementation task should be sufficiently detailed to explain:

- Objective
- Business context
- Scope
- Features
- Technical requirements
- Frontend responsibilities
- Backend responsibilities
- Database changes
- API requirements
- Dependencies
- Security considerations
- Implementation steps
- Testing requirements
- Acceptance criteria
- Definition of Done
- Expected deliverables

A task must be understandable without depending on hidden conversation context.

Do not create superficial tasks.

Do not split work unnecessarily.

Do not combine unrelated features into oversized tasks.

Every requirement from `restoflow-final.md` must be accounted for in the delivery plan.

---

# 10. DOCUMENTATION AND TASK TRACEABILITY

Maintain a clear relationship between:

- Original requirements
- Architecture decisions
- Database design
- API design
- Design system
- Delivery tasks
- Testing and acceptance criteria

Every important requirement must have an identifiable implementation destination.

Every acceptance criterion must have a corresponding verification strategy.

Preserve all original non-goals.

Avoid contradictions between documentation files.

Whenever an architectural or business decision changes, update the relevant documents.

---

# 11. FUTURE DEVELOPMENT WORKFLOW

Establish a reliable workflow for future implementation sessions.

Whenever I ask you to implement something:

1. Recover the current project context.
2. Read the relevant delivery task.
3. Read related documentation.
4. Inspect the existing codebase.
5. Understand previous implementation decisions.
6. Identify dependencies.
7. Prepare an implementation plan.
8. Implement the requested scope.
9. Run appropriate tests.
10. Verify acceptance criteria.
11. Update the relevant documentation.
12. Update project progress and delivery status.
13. Record important technical discoveries in notes.md.

Never automatically move to another task after completing one.

Wait for my instruction.

Never mark work completed without verification.

Do not implement unrelated features unless required by the approved scope.

---

# 12. PROJECT QUALITY STANDARDS

Prepare the project for long-term maintainability.

Pay attention to:

- Type safety
- Secure authentication
- Backend authorization
- Tenant isolation
- Branch-level permissions
- Data integrity
- Financial accuracy
- Error handling
- Input validation
- Reusable components
- Consistent UI/UX
- Responsive design
- Performance
- Testability
- Maintainability
- Production readiness

Do not add features that are explicitly excluded by the requirements.

Do not make unnecessary technical assumptions that change product behavior.

---

# 13. EXECUTION STRATEGY

Follow this sequence:

**Step 1:** Inspect the existing repository structure.

**Step 2:** Read the complete `restoflow-final.md`.

**Step 3:** Analyze all requirements and identify dependencies.

**Step 4:** Independently decide the complete architecture.

**Step 5:** Independently decide the documentation structure.

**Step 6:** Independently establish the design direction and write `design.md`.

**Step 7:** Create the root `CLAUDE.md`.

**Step 8:** Prepare `.claude/` configuration.

**Step 9:** Create all necessary project documentation inside `projects-docs/`.

**Step 10:** Independently divide the project into delivery tasks and write all task files inside `projects-docs/delivery/`.

**Step 11:** Establish requirement-to-task traceability.

**Step 12:** Review all documentation for completeness and consistency.

**Step 13:** Report the completed project foundation.

You may adjust the sequence when there is a clear technical reason.

---

# 14. IMPORTANT EXECUTION RESTRICTIONS

During this phase:

- Do not implement actual application features.
- Do not start building dashboard pages.
- Do not implement API endpoints.
- Do not create database migrations or start feature implementation.
- Do not write unnecessary application code.
- Do not change the existing root folder structure.
- Do not ignore the original requirement document.
- Do not wait for me to define tasks.
- Do not ask me to choose technical architecture.
- Do not ask me to choose the design system.
- Do not ask me to divide the project into phases.

Your responsibility is to complete the planning, architecture, documentation, design, and delivery preparation independently.

You may inspect existing files and configurations to understand the repository.

---

# 15. FINAL SELF-REVIEW

Before reporting completion, conduct a complete review.

Ask yourself:

- Did I understand every requirement?
- Did I preserve the existing folder structure?
- Did I make all necessary technical decisions?
- Is the architecture consistent?
- Is the database design complete?
- Is the API plan complete?
- Is the design direction specific and actionable?
- Is CLAUDE.md sufficient for future sessions?
- Is the documentation easy to navigate?
- Is the delivery breakdown realistic?
- Are task dependencies correct?
- Is every requirement covered?
- Are all acceptance criteria traceable?
- Are there any contradictions?
- Did I avoid unnecessary complexity?
- Did I avoid implementing actual application features?

Fix any issues you identify before finishing.

---

# 16. FINAL REPORT

After completing everything, provide:

1. Final repository structure.
2. Documentation created.
3. Architecture decisions.
4. Design direction.
5. Database and API planning summary.
6. Delivery task breakdown and reasoning.
7. Requirement coverage status.
8. Pending business questions.
9. Important assumptions.
10. Recommended first implementation task.

Clearly distinguish completed work from anything still pending.

---

# FINAL DIRECTIVE

You are not simply following a predefined checklist.

You are the architect and technical owner responsible for preparing Restoflow for development.

I provide the product requirements and define the existing root folder structure.

**You independently decide everything else.**

Do not ask me to define your work.

Do not impose arbitrary task counts or predefined architectures.

Think deeply, analyze the entire product, make sound decisions, document them, and prepare a complete development-ready project foundation.

Start by inspecting the repository and reading the complete `restoflow-final.md`.

Complete the entire preparation phase before reporting back.

Do not start actual application development.