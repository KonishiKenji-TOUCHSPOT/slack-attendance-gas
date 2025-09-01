# セキュリティガイド

## 🔒 機密情報の管理

このプロジェクトでは、Slack APIトークンやスプレッドシートIDなどの機密情報を扱います。これらの情報を適切に管理することが重要です。

### 機密情報の種類

1. **Slack Bot User OAuth Token** (`xoxb-` で始まる)
2. **Slack Channel ID** 
3. **Google Spreadsheet ID**
4. **Slack User ID** (マッピング用)

### ⚠️ 重要な注意事項

- **実際のトークンやIDをGitリポジトリにコミットしないでください**
- コード内では必ずプレースホルダー値を使用してください
- 個人の設定ファイルは `.gitignore` に追加済みです

### 🛡️ 安全な設定方法

#### 方法1: Code.gsファイルで直接設定（推奨）

```javascript
// プレースホルダーを実際の値に置き換えて使用
const SLACK_BOT_TOKEN = 'xoxb-YOUR_ACTUAL_TOKEN_HERE';
const TARGET_CHANNEL_ID = 'YOUR_ACTUAL_CHANNEL_ID';
const SPREADSHEET_ID = 'YOUR_ACTUAL_SPREADSHEET_ID';
```

#### 方法2: Google Apps Scriptのプロパティサービス（上級者向け）

```javascript
// スクリプトプロパティから取得
const SLACK_BOT_TOKEN = PropertiesService.getScriptProperties().getProperty('SLACK_BOT_TOKEN');
const TARGET_CHANNEL_ID = PropertiesService.getScriptProperties().getProperty('TARGET_CHANNEL_ID');
const SPREADSHEET_ID = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
```

GASエディタで以下のコードを実行してプロパティを設定：

```javascript
function setProperties() {
  const properties = PropertiesService.getScriptProperties();
  properties.setProperties({
    'SLACK_BOT_TOKEN': 'xoxb-your-actual-token',
    'TARGET_CHANNEL_ID': 'your-actual-channel-id',
    'SPREADSHEET_ID': 'your-actual-spreadsheet-id'
  });
}
```

### 📋 セキュリティチェックリスト

- [ ] 実際のAPIトークンがGitリポジトリにコミットされていない
- [ ] `.gitignore` ファイルが適切に設定されている
- [ ] 個人設定ファイルが除外されている
- [ ] チームメンバーにセキュリティガイドが共有されている

### 🚨 トークンが漏洩した場合の対処法

1. **即座にトークンを無効化**
   - Slack APIサイトでアプリを削除または再生成

2. **新しいトークンを生成**
   - 新しいSlackアプリを作成
   - 必要なスコープを再設定

3. **設定を更新**
   - 新しいトークンでCode.gsを更新
   - 動作確認を実施

### 📞 サポート

セキュリティに関する質問や問題が発生した場合は、プロジェクト管理者に連絡してください。