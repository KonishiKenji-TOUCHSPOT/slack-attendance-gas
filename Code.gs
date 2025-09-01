// ==========================================================
// Google Apps Script × Slack連携 勤怠記録システム
// ==========================================================
// 
// このスクリプトは、Slackの勤怠連絡をGoogleスプレッドシートに自動記録します。
// 
// 使用方法:
// 1. 設定項目を環境に合わせて変更
// 2. 手動実行またはトリガー設定で自動実行
// 
// 対応するSlack投稿形式:
// - 親メッセージ: "勤怠連絡：11月20日(月)"
// - スレッド内: "勤務開始します。" / "勤務終了しています。"
// 
// 対応チャンネル:
// - パブリックチャンネル (#)
// - プライベートチャンネル (🔒) - 追加設定が必要
// 
// ==========================================================

// ==========================================================
// !!! 設定項目 !!! (お客様の環境に合わせて必ず変更してください)
// ==========================================================

// Slack API設定
const SLACK_BOT_TOKEN = 'xoxb-YOUR_SLACK_BOT_TOKEN';       // ①で取得したBot User OAuth Tokenをここに貼り付ける
const TARGET_CHANNEL_ID = 'YOUR_SLACK_CHANNEL_ID';         // ①で取得した勤怠連絡チャンネルのIDをここに貼り付ける

// Googleスプレッドシート設定
const SPREADSHEET_ID = 'YOUR_SPREADSHEET_ID';             // 記録先のGoogleスプレッドシートのID (URLから取得)

// ①で控えた情報をもとに、SlackユーザーIDとスプレッドシート上のユーザー名を紐づけるマッピングを作成
// 例: { 'U1234567890': '小西健司', 'U9876543210': '山田太郎' }
const SLACK_USER_ID_TO_SHEET_NAME_MAP = {
  'U012ABCDEF': '小西健司', // 例: 自分のSlackユーザーIDとスプレッドシート上の名前
  // 他のユーザーがいる場合はここに追加
  // 'U023FGHIJK': '山田太郎',
};

// スプレッドシートの列設定
const DATE_COL_INDEX = 2;       // B列 (スプレッドシートの列番号。GAS配列インデックスは-1)
const START_TIME_COL_INDEX = 4; // D列
const END_TIME_COL_INDEX = 5;   // E列

// タイムゾーン設定
const SPREADSHEET_TIMEZONE = 'Asia/Tokyo'; // スプレッドシートのタイムゾーン (日本時間)

// デバッグ設定
const DEBUG_MODE = true; // デバッグログを有効にする場合はtrue

// ==========================================================
// メイン処理 (この部分は通常変更不要です)
// ==========================================================

/**
 * Slackの勤怠連絡を処理し、スプレッドシートに記録するメイン関数
 * この関数を手動実行するか、トリガーで自動実行してください
 */
function processSlackAttendance() {
  console.log('--- processSlackAttendance started ---');
  
  try {
    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    console.log(`Spreadsheet opened: ${ss.getName()}`);

    // チャンネル情報を取得してプライベートチャンネルかどうか確認
    const channelInfo = getSlackChannelInfo(TARGET_CHANNEL_ID);
    if (channelInfo) {
      if (channelInfo.is_private) {
        console.log('⚠️ プライベートチャンネルを検出しました。追加の権限が必要な場合があります。');
      } else {
        console.log('✓ パブリックチャンネルです。');
      }
    }

    // Slackから最新のメッセージ履歴を取得 (最新20件を見る。親メッセージを確実に見つけるため)
    const history = getSlackChannelHistory(TARGET_CHANNEL_ID, 20);

    if (!history || !history.messages) {
      console.warn('No messages found or error fetching history from Slack.');
      return;
    }

    console.log(`Found ${history.messages.length} messages in channel`);

    let processedCount = 0;

    for (const msg of history.messages) {
      // 親メッセージが「勤怠連絡：mm月dd日(aaa)」の形式かを確認
      // 例: "勤怠連絡：11月20日(月)"
      const parentMatch = msg.text && msg.text.match(/勤怠連絡：(\d{1,2})月(\d{1,2})日\(\w+\)/);
      if (parentMatch) {
        const threadTs = msg.ts; // スレッドのタイムスタンプ (ユニークID)
        const parentMonth = parseInt(parentMatch[1]);
        const parentDay = parseInt(parentMatch[2]);
        
        console.log(`Found attendance thread for ${parentMonth}/${parentDay}`);
        
        // 親メッセージが投稿された年を基準とする（通常は現在の年）
        const parentDate = new Date(parseFloat(msg.ts) * 1000);
        const currentYear = parentDate.getFullYear();

        // スレッド内のメッセージを取得
        const replies = getSlackThreadReplies(TARGET_CHANNEL_ID, threadTs);

        if (replies && replies.messages) {
          console.log(`Found ${replies.messages.length} messages in thread`);
          
          // replies.messagesの最初の要素は親メッセージ自体なのでスキップ
          for (const reply of replies.messages) {
            if (reply.bot_id || reply.ts === threadTs) continue; // Botの投稿や親メッセージ自体はスキップ

            const text = reply.text;
            const userId = reply.user; // 投稿ユーザーのID
            const replyTimestamp = parseFloat(reply.ts); // 投稿タイムスタンプ (秒単位)

            let type = null;
            if (text.includes('勤務開始します。')) {
              type = '勤務開始';
            } else if (text.includes('勤務終了しています。')) {
              type = '勤務終了';
            }

            if (type) {
              const userName = getUserNameFromSlackId(userId);

              if (!userName) {
                console.warn(`User ID "${userId}" not found in SLACK_USER_ID_TO_SHEET_NAME_MAP. Skipping this reply.`);
                continue;
              }

              // スプレッドシート上のシート名を動的に生成 (例: 202311_小西健司)
              const sheetName = `${currentYear}${String(parentMonth).padStart(2, '0')}_${userName}`;
              const sheet = ss.getSheetByName(sheetName);

              if (!sheet) {
                console.warn(`Sheet "${sheetName}" not found for user "${userName}". Please check sheet name or mapping. Skipping this reply.`);
                continue;
              }

              // Slackの投稿時刻を日本のタイムゾーンでHH:mm形式にフォーマット
              const postDate = new Date(replyTimestamp * 1000); // タイムスタンプは秒単位、Dateはミリ秒単位
              const formattedTime = Utilities.formatDate(postDate, SPREADSHEET_TIMEZONE, 'HH:mm');

              // 親メッセージの日付をYYYY/MM/DD形式に変換 (現在の年を使用)
              const targetDate = Utilities.formatDate(new Date(currentYear, parentMonth - 1, parentDay), SPREADSHEET_TIMEZONE, 'yyyy/MM/dd');

              const success = updateSpreadsheet(sheet, targetDate, formattedTime, type);
              if (success) {
                processedCount++;
              }
            }
          }
        }
      }
    }
    
    console.log(`Processed ${processedCount} attendance records`);
    
  } catch (error) {
    console.error(`Error in processSlackAttendance: ${error.message}`);
    console.error(`Stack trace: ${error.stack}`);
  }
  
  console.log('--- processSlackAttendance finished ---');
}

// ==========================================================
// ヘルパー関数 (この部分は通常変更不要です)
// ==========================================================

/**
 * Slackチャンネルの情報を取得する
 * @param {string} channelId - チャンネルID
 * @returns {object|null} - チャンネル情報オブジェクト
 */
function getSlackChannelInfo(channelId) {
  const url = `https://slack.com/api/conversations.info?channel=${channelId}`;
  const options = {
    'method': 'get',
    'headers': {
      'Authorization': `Bearer ${SLACK_BOT_TOKEN}`
    },
    'muteHttpExceptions': true
  };
  
  try {
    const response = UrlFetchApp.fetch(url, options);
    const jsonResponse = JSON.parse(response.getContentText());
    
    if (!jsonResponse.ok) {
      if (jsonResponse.error === 'channel_not_found') {
        console.error(`チャンネルが見つかりません: ${channelId}`);
        console.error('プライベートチャンネルの場合、アプリがチャンネルに参加しているか確認してください。');
      } else if (jsonResponse.error === 'missing_scope') {
        console.error('必要なスコープが不足しています。');
        console.error('プライベートチャンネルには以下のスコープが必要です:');
        console.error('- groups:read');
        console.error('- groups:history');
      } else {
        console.error(`Slack API Error (conversations.info): ${jsonResponse.error}`);
      }
      return null;
    }
    
    return jsonResponse.channel;
  } catch (e) {
    console.error(`Error fetching Slack channel info: ${e.message}`);
    return null;
  }
}

/**
 * Slackチャンネルの履歴を取得する
 * @param {string} channelId - チャンネルID
 * @param {number} limit - 取得するメッセージ数
 * @returns {object|null} - メッセージ履歴オブジェクト
 */
function getSlackChannelHistory(channelId, limit = 10) {
  const url = `https://slack.com/api/conversations.history?channel=${channelId}&limit=${limit}`;
  const options = {
    'method': 'get',
    'headers': {
      'Authorization': `Bearer ${SLACK_BOT_TOKEN}`
    },
    'muteHttpExceptions': true // エラー時も例外を投げずにレスポンスを返す
  };
  
  try {
    const response = UrlFetchApp.fetch(url, options);
    const jsonResponse = JSON.parse(response.getContentText());
    
    if (!jsonResponse.ok) {
      if (jsonResponse.error === 'channel_not_found') {
        console.error(`チャンネルが見つかりません: ${channelId}`);
        console.error('プライベートチャンネルの場合、以下を確認してください:');
        console.error('1. アプリがチャンネルに参加しているか');
        console.error('2. チャンネルIDが正しいか');
        console.error('3. 必要なスコープが設定されているか');
      } else if (jsonResponse.error === 'missing_scope') {
        console.error('必要なスコープが不足しています。');
        console.error('プライベートチャンネルには以下のスコープが必要です:');
        console.error('- groups:read');
        console.error('- groups:history');
        console.error('- channels:read');
        console.error('- channels:history');
      } else if (jsonResponse.error === 'access_denied') {
        console.error('アクセスが拒否されました。');
        console.error('プライベートチャンネルにアクセスする権限がありません。');
      } else {
        console.error(`Slack API Error (conversations.history): ${jsonResponse.error}. Details: ${jsonResponse.error_description || 'No description'}`);
      }
      return null;
    }
    
    return jsonResponse;
  } catch (e) {
    console.error(`Error fetching Slack channel history: ${e.message}`);
    return null;
  }
}

/**
 * Slackスレッドの返信を取得する
 * @param {string} channelId - チャンネルID
 * @param {string} threadTs - スレッドのタイムスタンプ
 * @returns {object|null} - スレッドの返信オブジェクト
 */
function getSlackThreadReplies(channelId, threadTs) {
  const url = `https://slack.com/api/conversations.replies?channel=${channelId}&ts=${threadTs}`;
  const options = {
    'method': 'get',
    'headers': {
      'Authorization': `Bearer ${SLACK_BOT_TOKEN}`
    },
    'muteHttpExceptions': true
  };
  
  try {
    const response = UrlFetchApp.fetch(url, options);
    const jsonResponse = JSON.parse(response.getContentText());
    
    if (!jsonResponse.ok) {
      console.error(`Slack API Error (conversations.replies): ${jsonResponse.error}. Details: ${jsonResponse.error_description || 'No description'}`);
      return null;
    }
    
    return jsonResponse;
  } catch (e) {
    console.error(`Error fetching Slack thread replies: ${e.message}`);
    return null;
  }
}

/**
 * SlackユーザーIDからスプレッドシート上のユーザー名を取得する
 * @param {string} userId - SlackユーザーID
 * @returns {string|null} - スプレッドシート上のユーザー名、またはnull
 */
function getUserNameFromSlackId(userId) {
  // 事前に定義したマッピングからユーザー名を取得
  return SLACK_USER_ID_TO_SHEET_NAME_MAP[userId] || null;
}

/**
 * スプレッドシートを更新する
 * @param {GoogleAppsScript.Spreadsheet.Sheet} sheet - 対象シートオブジェクト
 * @param {string} targetDate - 検索対象の日付 (yyyy/MM/dd)
 * @param {string} timeStr - 記録する時刻 (HH:mm)
 * @param {'勤務開始'|'勤務終了'} type - 記録タイプ
 * @returns {boolean} - 更新が成功したかどうか
 */
function updateSpreadsheet(sheet, targetDate, timeStr, type) {
  try {
    const range = sheet.getDataRange();
    const values = range.getValues(); // シートの全データを配列として取得

    for (let i = 0; i < values.length; i++) {
      // B列の日付を yyyy/MM/dd 形式に変換して比較
      const rowDateValue = values[i][DATE_COL_INDEX - 1]; // B列の値 (配列インデックスは0から)
      if (!rowDateValue) continue;

      let rowDateStr;
      // B列の値がDateオブジェクトの場合と文字列の場合に対応
      if (rowDateValue instanceof Date) {
        rowDateStr = Utilities.formatDate(rowDateValue, SPREADSHEET_TIMEZONE, 'yyyy/MM/dd');
      } else {
        rowDateStr = String(rowDateValue); // 文字列の場合はそのまま使用
      }

      if (rowDateStr === targetDate) {
        // 該当行を見つけた
        if (type === '勤務開始') {
          const currentStartTime = values[i][START_TIME_COL_INDEX - 1];
          if (!currentStartTime) { // D列が空の場合のみ記録
            sheet.getRange(i + 1, START_TIME_COL_INDEX).setValue(timeStr);
            console.log(`[Success] Recorded Start Time for ${targetDate} (${timeStr}) in sheet "${sheet.getName()}".`);
            return true;
          } else {
            console.warn(`[Skip] Start Time for ${targetDate} already recorded as "${currentStartTime}". Skipping.`);
            return false;
          }
        } else if (type === '勤務終了') {
          const currentEndTime = values[i][END_TIME_COL_INDEX - 1];
          if (!currentEndTime) { // E列が空の場合のみ記録
            sheet.getRange(i + 1, END_TIME_COL_INDEX).setValue(timeStr);
            console.log(`[Success] Recorded End Time for ${targetDate} (${timeStr}) in sheet "${sheet.getName()}".`);
            return true;
          } else {
            console.warn(`[Skip] End Time for ${targetDate} already recorded as "${currentEndTime}". Skipping.`);
            return false;
          }
        }
      }
    }
    
    console.warn(`[Failed] No matching date "${targetDate}" found in sheet "${sheet.getName()}". Please ensure date exists.`);
    return false;
    
  } catch (error) {
    console.error(`Error updating spreadsheet: ${error.message}`);
    return false;
  }
}

// ==========================================================
// テスト・デバッグ用関数
// ==========================================================

/**
 * 設定の妥当性をチェックするテスト関数
 * 初回セットアップ時に実行して、設定が正しいか確認してください
 */
function testConfiguration() {
  console.log('=== Configuration Test ===');
  
  // スプレッドシートの存在確認
  try {
    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    console.log(`✓ Spreadsheet found: ${ss.getName()}`);
    
    // シートの存在確認
    const currentDate = new Date();
    const currentYear = currentDate.getFullYear();
    const currentMonth = currentDate.getMonth() + 1;
    
    for (const [userId, userName] of Object.entries(SLACK_USER_ID_TO_SHEET_NAME_MAP)) {
      const sheetName = `${currentYear}${String(currentMonth).padStart(2, '0')}_${userName}`;
      const sheet = ss.getSheetByName(sheetName);
      
      if (sheet) {
        console.log(`✓ Sheet found: ${sheetName}`);
      } else {
        console.warn(`⚠ Sheet not found: ${sheetName} (for user: ${userName})`);
      }
    }
    
  } catch (error) {
    console.error(`✗ Spreadsheet error: ${error.message}`);
  }
  
  // Slack API接続テスト
  try {
    const testResponse = getSlackChannelHistory(TARGET_CHANNEL_ID, 1);
    if (testResponse && testResponse.ok) {
      console.log('✓ Slack API connection successful');
    } else {
      console.error('✗ Slack API connection failed');
    }
  } catch (error) {
    console.error(`✗ Slack API error: ${error.message}`);
  }
  
  // チャンネル情報の確認
  try {
    const channelInfo = getSlackChannelInfo(TARGET_CHANNEL_ID);
    if (channelInfo) {
      console.log(`✓ Channel info retrieved: ${channelInfo.name}`);
      if (channelInfo.is_private) {
        console.log('⚠️ This is a private channel. Make sure the app has proper permissions.');
      }
    } else {
      console.error('✗ Could not retrieve channel info');
    }
  } catch (error) {
    console.error(`✗ Channel info error: ${error.message}`);
  }
  
  console.log('=== Configuration Test Complete ===');
}

/**
 * 現在の設定を表示する関数
 */
function showCurrentConfiguration() {
  console.log('=== Current Configuration ===');
  console.log(`Slack Bot Token: ${SLACK_BOT_TOKEN.substring(0, 10)}...`);
  console.log(`Target Channel ID: ${TARGET_CHANNEL_ID}`);
  console.log(`Spreadsheet ID: ${SPREADSHEET_ID}`);
  console.log(`Timezone: ${SPREADSHEET_TIMEZONE}`);
  console.log('User Mappings:');
  
  for (const [userId, userName] of Object.entries(SLACK_USER_ID_TO_SHEET_NAME_MAP)) {
    console.log(`  ${userId} -> ${userName}`);
  }
  
  console.log('=== Configuration End ===');
}

/**
 * プライベートチャンネル専用のテスト関数
 */
function testPrivateChannelAccess() {
  console.log('=== Private Channel Access Test ===');
  
  const channelInfo = getSlackChannelInfo(TARGET_CHANNEL_ID);
  if (channelInfo) {
    console.log(`Channel Name: ${channelInfo.name}`);
    console.log(`Is Private: ${channelInfo.is_private ? 'Yes' : 'No'}`);
    console.log(`Channel ID: ${channelInfo.id}`);
    
    if (channelInfo.is_private) {
      console.log('⚠️ プライベートチャンネルです。以下の設定を確認してください:');
      console.log('1. Slackアプリがチャンネルに参加しているか');
      console.log('2. 必要なスコープが設定されているか:');
      console.log('   - groups:read');
      console.log('   - groups:history');
      console.log('   - channels:read');
      console.log('   - channels:history');
    }
  } else {
    console.error('✗ チャンネル情報の取得に失敗しました');
  }
  
  console.log('=== Private Channel Access Test Complete ===');
}