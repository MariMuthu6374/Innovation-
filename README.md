# Innovation Automation Workspace

This workspace has been structured to follow the framework architecture and formats of `ERP.Automation.WEB`.

## Directory Structure

```
Innovation/
├── .vscode/
│   └── launch.json                  # VS Code Playwright single-file debugging configuration
├── assets/                          # Static assets, logos, and fixture media (.gitkeep)
├── reports/                         # Local HTML, JSON, and JUnit test run outputs
├── screenshots/                     # Failure and debug screenshot captures
├── test-data/                       # Test data payloads and JSON files
├── src/
│   ├── api/                         # API service clients and backend request handlers
│   ├── components/                  # Reusable UI component models (tables, headers, dialogs)
│   ├── pages/                       # Page Object Model (POM) classes
│   ├── readers/                     # Data readers and parsers
│   ├── reporters/
│   │   └── ConsoleProgressReporter.ts # Custom two-line live console progress reporter
│   ├── reports/
│   │   ├── failures/                # Failure snapshots, logs, and HTML/PDF artifacts
│   │   └── Publish/                 # Packaged reports ready for CI/CD artifact publication
│   ├── types/                       # TypeScript interfaces, types, and model definitions
│   └── utils/
│       ├── dates.ts                 # Date formatting and manipulation helpers
│       ├── testLogger.ts            # Colored ANSI terminal logger (logPass, logFail, logInfo)
│       └── report/
│           ├── consoleHelper.ts     # Terminal banners and box formatting
│           ├── pdfRenderer.ts       # Headless Chromium PDF rendering & chunking logic
│           └── ReportableStep.ts    # executeReportableStep wrapper with automatic failure screenshots
├── tests/
│   ├── constants/
│   │   └── testConfig.ts            # Environment constants and directory paths
│   ├── regression/                  # Regression test suites (ready for your test specs)
│   ├── smoke/                       # Smoke test suites (ready for your test specs)
│   ├── scripts/                     # Standalone maintenance / setup scripts
│   ├── scratch/                     # Scratchpad / temporary test experiments
│   ├── global-setup.ts              # Global initialization, report cleaning, session setup
│   └── global-teardown.ts           # Global report packaging and Allure report generator
├── .env.example                     # Environment template (URL, user credentials)
├── .gitignore                       # Standard Playwright + report ignores
├── package.json                     # Dependencies and test runner scripts
├── playwright.config.ts             # Playwright multi-reporter and browser configuration
└── tsconfig.json                    # TypeScript compiler options
```

## Available Scripts

In the terminal under `D:\Innovation`, run:

- **Run tests:**
  ```bash
  npm test
  ```

- **Run in headed mode:**
  ```bash
  npm run test:headed
  ```

- **Interactive UI Mode:**
  ```bash
  npm run test:ui
  ```

- **Generate & Open Allure Report:**
  ```bash
  npm run allure:generate
  npm run allure:open
  ```
