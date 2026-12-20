# Clipflow on Windows

Daniel, this guide walks you from a source video to a finished export on your PC. The editing, preview and export happen on your device. Your ChatGPT account is used during the planning step.

## Open Studio

1. Download `Clipflow-windows-x64.zip` from the [latest Windows release](https://github.com/aminemons/clipflow/releases/latest).
2. Extract the whole ZIP. Open the `Clipflow` folder and run **Start Film Editor.cmd**. Leave the files together.
3. You can also use [Clipflow Studio](https://clipflow-aminemons.vercel.app/browser.html?lang=en) in current Microsoft Edge or Chrome.

## Try an existing project

1. In Clipflow, open **Example** and choose **Download the film project**.
2. Choose **Open downloaded project** and select `before-the-board.clipflow`. Studio opens the editable cut with its source footage, transcript, titles and sound.
3. Select **Review → Render preview**. Play the preview, then select **Export → Export video → Download video**.

## Make a cut from your footage

1. In **Source**, import an MP4 and its SRT or VTT if available. You can preview the source as you work.
2. In **Plan**, choose an output format and select **ChatGPT**. Enter a short brief, such as “Explain the most useful point in 25 seconds.” Choose **Copy prompt**.
3. Open [ChatGPT](https://chatgpt.com/) and sign in with your own account. Paste the prompt. If it contains a transcript placeholder, replace it with your timestamped transcript before sending.
4. Read the proposed cut and check the timestamps. Copy the JSON response into **Edit plan JSON** and select **Create editable cut**. You can also use **Suggestions** or **Manual** in Clipflow.
5. In **Edit**, adjust the kept sections, titles, framing, captions and sound while using the monitor and timeline. To add footage from Higgsfield, download the video through your own Higgsfield account, then open **Edit → B-roll**, move the playhead and select **Add B-roll video**. Clipflow keeps the source audio under the insert.
6. Open **Review** and render the current edit. Listen for clean speech and check that captions and framing work throughout the cut. Select **Export**, choose a resolution and download the video. Use **Download SRT** if you need a separate captions file.

## If you get stuck

- For a missing or unsupported source, use a playable H.264 MP4 and reopen the project.
- If JSON is rejected, keep the specified fields, use numeric source seconds, and make sure the kept ranges are in order and inside your footage.
- The ChatGPT step uses your account in ChatGPT itself. Clipflow can assemble and export the returned plan even when your PC is offline. API credentials in the advanced provider settings are for separately configured API requests.
