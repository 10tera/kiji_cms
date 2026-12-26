@AGENTS.md

## Claude Code 向けの補足

- `/next-task` スキルで、自律開発ループを 1 タスク分実行する。コミットからマージまで自動で進め、**人間の判断が必要なときだけ止まって聞く**
- `/adr` スキルで、設計判断の **提案**（ステータス「提案」の ADR）を書く。AI は承認しない
- `/decide` スキル（人間専用）で、判断待ちの提案を 1 件ずつ確認して決める
- コミット前の自己レビューには `architecture-reviewer` サブエージェントを使う（差分だけを渡し、結論は渡さない）
- 編集したファイルは PostToolUse フック（`scripts/hooks/format-file.sh`）で、oxlint による自動修正と oxfmt による整形がかかる
- 権限の設定は `.claude/settings.json` にある。本番デプロイ系のコマンドは deny、人間が管理するファイル（AGENTS.md、CLAUDE.md、docs/architecture.md、.claude/）の編集は ask にしてある
