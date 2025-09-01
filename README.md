# Google Apps Script × Slack連携 勤怠記録システム

このシステムは、Slackの勤怠連絡をGoogleスプレッドシートに自動記録するGoogle Apps Script (GAS) プロジェクトです。

## 📋 概要

- **目的**: Slackでの勤怠連絡を自動的にGoogleスプレッドシートに記録
- **対応形式**: 
  - 親メッセージ: `勤怠連絡：11月20日(月)`
  - スレッド内: `勤務開始します。` / `勤務終了しています。`
- **自動化**: 時間主導型トリガーで定期的に実行

## 🚀 セットアップ手順

### ⓪ 事前準備

#### 必要なアカウント・権限
- **Googleアカウント**: GASの実行、スプレッドシートの利用に必要
- **Slackワークスペース**: 管理者権限またはアプリの追加・管理権限
- **Googleスプレッドシート**: 記録先のスプレッドシート

#### スプレッドシートの準備
以下の構造を持つシートをユーザーごとに用意してください：

**シート名**: `YYYYMM_ユーザー名` （例: `202311_小西健司`）

**列構成**:
| A列 | B列 | C列 | D列 | E列 |
|:--|:-----------|:--|:-----|:-----|
| | 2023/11/01 | | 09:00 | 18:00 |
| | 2023/11/02 | | 09:30 | 18:30 |
| ... | ... | | ... | ... |

- **B列**: 日付 (YYYY/MM/DD)
- **D列**: 勤務開始時間 (HH:MM)
- **E列**: 勤務終了時間 (HH:MM)

### ① Slackアプリの作成と設定

#### 1. Slack APIサイトにアクセス
ブラウザで https://api.slack.com/apps にアクセスし、Slackワークスペースのユーザーでログイン

#### 2. 新しいアプリの作成
1. 「Create New App」ボタンをクリック
2. 「From scratch」を選択
3. **App Name**: `勤怠記録App` (任意のわかりやすい名前)
4. **Pick a workspace**: 連携したいSlackワークスペースを選択
5. 「Create App」をクリック

#### 3. Botトークンのスコープ（権限）の追加
1. 左側のメニューから「OAuth & Permissions」をクリック
2. 「Scopes」セクションまでスクロールダウン
3. 「Bot Token Scopes」の「Add an OAuth Scope」をクリック
4. 以下のスコープを一つずつ追加：
   - `channels:history`
   - `chat:read`
   - `users:read`
   - `users:read.email` (推奨)
5. ページ上部の「Install to Workspace」ボタンをクリック
6. 承認画面で「許可する」をクリック

#### 4. 必要な情報の取得

**Bot User OAuth Tokenの取得**:
- 「OAuth & Permissions」ページの「OAuth Tokens for Your Workspace」セクション
- `xoxb-` から始まるトークンをコピー

**チャンネルIDの取得**:
- 勤怠連絡を行うSlackチャンネルを開く
- チャンネル名をクリック
- 詳細情報ウィンドウの一番下の「IDをコピー」をクリック

**ユーザーIDの取得**:
- Slackで対象ユーザーのプロフィールを開く
- 右上の「その他」（点3つのアイコン）から「メンバーIDをコピー」をクリック
- 全ユーザーのSlackユーザーIDとスプレッドシートのユーザー名をリストアップ

例：
```
Slack ID: U012ABCDEF / スプレッドシート名: 小西健司
Slack ID: U023FGHIJK / スプレッドシート名: 山田太郎
```

### ② Google Apps Script (GAS) プロジェクトの作成

#### 1. GASプロジェクトの作成
1. https://drive.google.com/ にアクセス
2. 左上の「＋新規」をクリック
3. 「その他」にカーソルを合わせ、「Google Apps Script」をクリック

#### 2. プロジェクト名の変更
- GASエディタの左上の「無題のプロジェクト」をクリック
- `Slack勤怠記録` などに変更

#### 3. コードの設定
1. エディタのデフォルトコードをすべて削除
2. `Code.gs` ファイルの内容をコピー＆ペースト
3. **設定項目の書き換え**:

```javascript
// 実際の値に置き換えてください
const SLACK_BOT_TOKEN = 'xoxb-XXXXXXXXXXXX-YYYYYYYYYYYY-ZZZZZZZZZZZZ';
const SPREADSHEET_ID = '1AbcDEfGhIjkLMnoPqrSTuVwXyZ012345';
const TARGET_CHANNEL_ID = 'C1234567890';

const SLACK_USER_ID_TO_SHEET_NAME_MAP = {
  'U012ABCDEF': '小西健司',
  'U023FGHIJK': '山田太郎',
};
```

#### 4. プロジェクトの保存
- フロッピーディスクアイコン（保存）をクリック
- または `Ctrl + S` (Mac: `Cmd + S`)

### ③ GASの承認と初回テスト実行

#### 1. 関数の実行
1. 関数セレクタで `processSlackAttendance` を選択
2. 「実行」ボタン（▶アイコン）をクリック

#### 2. 承認設定
1. 「承認が必要です」ダイアログで「権限を確認」をクリック
2. Googleアカウントを選択
3. 「Googleがこのアプリを確認していません」の場合：
   - 左下の「詳細」をクリック
   - 「(プロジェクト名) に移動」をクリック
4. 「許可」をクリック

#### 3. テスト実行
1. Slackの勤怠連絡チャンネルでテスト投稿：
   - 親メッセージ: `勤怠連絡：11月20日(月)`
   - スレッド内: `勤務開始します。` / `勤務終了しています。`
2. 数分待ってから再度実行
3. 実行ログを確認
4. GoogleスプレッドシートでD列/E列に時刻が記録されているか確認

#### 4. よくあるエラーと対処法

| エラー | 原因 | 対処法 |
|:--|:--|:--|
| `Invalid Slack token` | SLACK_BOT_TOKENが間違っている | ①に戻ってトークンを再確認 |
| `Sheet "..." not found` | シート名の設定ミス | スプレッドシートのシート名を確認 |
| `User ID "..." not found` | ユーザーマッピング未設定 | SLACK_USER_ID_TO_SHEET_NAME_MAPに追加 |
| `Error fetching Slack channel history` | チャンネルIDが間違っている | TARGET_CHANNEL_IDを再確認 |

### ④ 時間主導型トリガーの設定（自動実行化）

#### 1. トリガーメニューを開く
- GASエディタの左側のメニューから「トリガー」（時計のアイコン）をクリック

#### 2. 新しいトリガーの追加
- 右下の「＋トリガーを追加」ボタンをクリック

#### 3. トリガー設定
- **実行する関数を選択**: `processSlackAttendance`
- **実行するデプロイを選択**: `Head`
- **イベントのソースを選択**: `時間主導型`
- **時間ベースのトリガーのタイプを選択**: `分ベースのタイマー`
- **時間の間隔を選択**: `10分ごと` または `15分ごと`
- 「保存」をクリック

## 🔧 運用・メンテナンス

### テスト・デバッグ用関数

#### 設定テスト
```javascript
function testConfiguration()
```
- スプレッドシートの存在確認
- シートの存在確認
- Slack API接続テスト

#### 設定表示
```javascript
function showCurrentConfiguration()
```
- 現在の設定内容を表示

### 運用時の注意点

#### Slackの投稿ルール
- 親メッセージは `勤怠連絡：mm月dd日(aaa)` の形式を厳守
- 勤務開始・終了の連絡は必ずスレッド内で投稿
- 投稿文は `勤務開始します。` または `勤務終了しています。` を厳守

#### スプレッドシートの管理
- シート名（`YYYYMM_ユーザー名`）と列構成（B, D, E列）を維持
- 毎月新しいシートを作成する際は命名ルールを確認

#### エラーログの確認
- GASエディタの「実行ログ」を定期的に確認
- Google Cloud Platformの「Stackdriver Logging」も活用

#### トークンの更新
- SlackのBot User OAuth Tokenが無効になった場合
- Slack APIサイトで新しいトークンを取得
- GASコードの `SLACK_BOT_TOKEN` を更新

## 📁 ファイル構成

```
slack-attendance-gas/
├── Code.gs                    # メインのGASコード
├── README.md                  # このファイル
├── setup-guide.md            # 詳細セットアップガイド
└── troubleshooting.md        # トラブルシューティングガイド
```

## 🔒 セキュリティ

### ⚠️ 重要な注意事項
- **実際のSlack APIトークンやスプレッドシートIDをGitリポジトリにコミットしないでください**
- コード内では必ずプレースホルダー値（`YOUR_SLACK_BOT_TOKEN`など）を使用してください
- 詳細は [SECURITY.md](SECURITY.md) を参照してください

### 機密情報の管理
- `env.example` ファイルを参考に設定してください
- 個人設定ファイルは `.gitignore` で除外されています
- プロパティサービスの使用も推奨されます

## 📁 ファイル構成

```
slack-attendance-gas/
├── Code.gs                    # メインのGASコード
├── README.md                  # このファイル
├── SECURITY.md               # セキュリティガイド
├── env.example               # 環境変数テンプレート
├── package.json              # プロジェクト設定
└── .gitignore                # Git除外設定
```

## 🤝 サポート

エラーが発生した場合や不明な点がある場合は、以下を確認してください：

1. **実行ログの全文**
2. **設定項目の内容**（トークンは隠して）
3. **どのステップで何をしたか**

これらの情報があれば、スムーズな解決に繋がります。

## 📝 ライセンス

このプロジェクトはMITライセンスの下で公開されています。
