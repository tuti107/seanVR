# seanVR

Meta Quest 3S で動く VR ゲームを、Claude Code と一緒に作るためのプロジェクトです。

**遊ぶ: https://tuti107.github.io/seanVR/**

ゲームは Web ページとして作ります（WebXR）。Quest では**ブラウザで URL を開くだけ**で遊べます。
Unity、USB ケーブル、Quest の開発者モードは使いません。

## Quest で遊ぶ

1. Quest のブラウザで `tuti107.github.io/seanVR/` を開きます。初回にブックマークしておくと、次から入力が要りません。
2. **Enter XR** を押し、VR の許可を求められたら許可します。

更新したのに前の内容が出るときは、ページを再読み込みしてください。反映まで最大10分ほどかかることがあります。

### サンプルの操作

| 台 | できること | 操作 |
| --- | --- | --- |
| 左 | 黒い物をつかんで動かす | 指して、人差し指のトリガーを押し続ける |
| 中央 | ロボットが音を鳴らす | 指して、トリガーを引く |
| 右 | リングを回す | 指して、トリガーを押したまま動かす |

## iPhone から開発する

1. iPhone の Claude アプリで、PC につながっているセッションを開きます。
2. 作りたいものを頼みます。例: 「的を撃つゲームにして」
3. Claude が PC 上の Quest エミュレータで確認し、スクリーンショットを送ります。
4. 「Quest で試したい」と伝えると、Claude が公開します。
5. Quest でページを再読み込みします。

PC は電源を入れ、スリープさせずに Claude のアプリを開いたままにします。ノート PC は、ふたを閉じるとつながらなくなります。

## 公開せずに Quest で試す（任意）

同じ Wi-Fi にある Quest から、PC の開発サーバーを直接開く方法です。保存した変更がすぐ反映されます。

初回だけ、**PC の前で**次を実行し、Windows の管理者確認で「はい」を選びます。

```bash
npm run quest:setup
```

ポート 8443 を同じネットワーク内の機器にだけ開く設定です。自宅の Wi-Fi で使ってください。`npm run quest:remove` で元に戻せます。

2回目からは iPhone で「Wi-Fi で試したい」と頼めば、Claude が `npm run quest` を実行して URL を知らせます。
Quest で証明書の警告が出たら、「詳細設定」からそのまま進みます。自分の PC が作った証明書なので出る警告です。

開けないときは、PC と同じ Wi-Fi か確認してください。ゲスト用 Wi-Fi は機器同士の通信を止めていることがあります。

## 別の PC で始める

```bash
npm install
```

```bash
npx iwsdk adapter sync --tools claude
```

自分でエミュレータを触るときは `npm run dev` です。PC のブラウザが開きます。

## 中身

| 場所 | 内容 |
| --- | --- |
| `src/` | ゲームの動き（TypeScript） |
| `public/scenes/main.iwsdk.scene.json` | 物の配置 |
| `public/ui/` | パネルやラベル |
| `iwsdk.config.json` | VR の機能の設定 |
| `.github/workflows/deploy.yml` | 自動公開 |
| `scripts/` | Wi-Fi で Quest につなぐためのスクリプト |

使っている SDK: [Meta Immersive Web SDK](https://iwsdk.dev/)（IWSDK）
