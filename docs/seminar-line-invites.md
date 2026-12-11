# しほりINFOから個別体験リンクを返信（セミナー専用）

通常版・既存の招待コード入力を変更しない。既存UTAGEのLINE連携先Webhookは変更しない。本番前にプレビューで確認し、実際の参加者への配信はテスト後に切り替える。

1. セミナー専用DBに `docs/seminar-line-invites.sql` を適用。既存開始処理の5日間（120時間）と期限の計算はそのまま。
2. 専用環境の既存 `UNMEI_TRIAL_ONLY=1`、`UNMEI_TRIAL_ORIGIN`（末尾スラッシュなし）、DBの設定を使う。プレビューのリンク先はそのプレビューの正確な origin。プレビュー用DBまたはテスト専用の設定から始める。
3. 追加の秘密値は、64文字の小文字16進数（独立した32バイト乱数）を2つ別々に用意する。`UNMEI_LINE_INVITE_WEBHOOK_SECRET` と `UNMEI_LINE_INVITE_KEY` に安全な管理画面から登録。秘密値やLINEアクセストークンをチャット・URL・リポジトリ・ログに貼らない。当該公式LINEの発行済みチャネルアクセストークンを `UNMEI_LINE_CHANNEL_ACCESS_TOKEN` に設定。既存連携のトークンを失効させない。
4. `UNMEI_LINE_INVITE_CAMPAIGN` は同一セミナーの2回で固定。初回開始受付の締切 `UNMEI_LINE_INVITE_REDEEM_BEFORE` はタイムゾーン付きISO秒までの日時を、告知条件と照合して設定する。利用期限とは別。再送しても元の招待コードと開始時刻を維持するためキャンペーン中はキー・campaignを変更しない。
5. `UNMEI_LINE_INVITE_MODE=test` と、当該チャネルで確認した本人の生のLINEユーザーID `UNMEI_LINE_TEST_USER_ID` を設定。テストと本番のコードは別。他の読者は配信されない。configがない場合は受け付けない。
6. UTAGEのしほりINFOで「LINE自動応答」からテスト専用キーワード（完全一致）→「アクションを実行」→専用Webhook。URLは `https://<preview-host>/api/trial/line-invite`。POST本文の name/value に `secret`（秘密値）と `line_user_id`（`%line_id%`）**だけ**を設定。JSONかフォーム形式。実際にLINE Messaging APIのUで始まるユーザーIDが届くことを確認。IDがUTAGE内部専用、または形式が異なる場合は有効化しない。
7. SHIHORI本人で、合言葉→個別LINEが届く→リンクを開くだけでは開始しない→ボタンで開始→もう一度同じ合言葉/リンクで同一期限、を確認。テストで実配送が確認できてから、命名済み本番用キーワードを完全一致で切り替える。実際の合言葉は講義の最後に実参加者へ伝える。転送への対策が別途必要なら配信前に確認、合言葉だけではZoom出席を証明しない。
8. 緊急時は今回追加したUTAGEの自動応答のみを無効化。従来の体験ページと、既に発行・開始した体験を停止しない。初日動画の配信は今回のリンク発行と分離する。
