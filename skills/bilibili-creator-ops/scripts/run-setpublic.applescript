-- Injects cu-setpublic.js into the logged-in bilibili tab.
-- Prefers a upload-manager (Creation Center) tab, falls back to any
-- member.bilibili.com tab. Run with: osascript run-setpublic.applescript
-- (the JS file is resolved relative to this script's own location).
set selfPath to POSIX path of (path to me)
set scriptDir to do shell script "dirname " & quoted form of selfPath
set jsCode to do shell script "cat " & quoted form of (scriptDir & "/cu-setpublic.js")
tell application "Google Chrome"
	repeat with w in windows
		repeat with t in tabs of w
			if URL of t contains "upload-manager" then
				execute t javascript jsCode
				return "launched-upload-manager-tab"
			end if
		end repeat
	end repeat
	repeat with w in windows
		repeat with t in tabs of w
			if URL of t contains "member.bilibili.com" then
				execute t javascript jsCode
				return "launched-member-tab"
			end if
		end repeat
	end repeat
	return "NO_TAB_FOUND"
end tell