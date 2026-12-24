on run argv
	set jsPath to item 1 of argv
	set varName to item 2 of argv
	set maxWait to (item 3 of argv) as integer
	set jsCode to do shell script "cat " & quoted form of jsPath
	tell application "Google Chrome"
		set theTab to active tab of front window
		execute theTab javascript jsCode
	end tell
	set waited to 0
	repeat while waited < maxWait
		delay 1
		set waited to waited + 1
		tell application "Google Chrome"
			set val to execute theTab javascript ("window." & varName)
		end tell
		if val is not "pending" then return val
	end repeat
	return "TIMEOUT after " & maxWait & "s"
end run