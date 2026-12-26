# IWSDK project guidance

@AGENTS.md

# seanVR の進め方

- ユーザーは iPhone から Remote Control で指示する。PC の前での操作（管理者確認、画面のクリック）を前提にしない。避けられないときは、始める前に伝える。
- 開発サーバーは `npx iwsdk dev up --ai-mode agent`（画面なし）で動かす。見た目を見せるときはスクリーンショットを送る。
- 変更したら `npm run typecheck` とエミュレータで確認する。
- ユーザーが Quest で試したい、公開したいと言ったら `main` に push する。GitHub Actions が約1〜2分で https://tuti107.github.io/seanVR/ に公開する。`gh run watch` で成功を確かめてから知らせる。
- このリポジトリと公開ページは誰でも見られる。個人情報、秘密の値、公開できない素材をコミットしない。
