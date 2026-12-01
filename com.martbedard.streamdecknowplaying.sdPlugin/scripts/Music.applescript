use framework "Foundation"

on run argv
	set operation to item 1 of argv
	set output to current application's NSMutableDictionary's dictionary()
	if not (application "/System/Applications/Music.app" is running) then
		if operation is "artwork" then return missing value
		output's setObject:"notRunning" forKey:"status"
		return my encodeJSON(output)
	end if

	with timeout of 3 seconds
		if operation is "snapshot" then
			my snapshotInto(output)
		else if operation is "artwork" then
			return my trackArtwork(item 2 of argv)
		else
			my runCommand(operation, argv, output)
		end if
	end timeout
	return my encodeJSON(output)
end run

on snapshotInto(output)
	tell application "/System/Applications/Music.app"
		set playback to player state
		if playback is playing then
			output's setObject:"playing" forKey:"state"
		else if playback is paused then
			output's setObject:"paused" forKey:"state"
		else if playback is stopped then
			output's setObject:"stopped" forKey:"state"
			return
		else
			output's setObject:"unknown" forKey:"state"
		end if
		try
			set playingTrack to get current track
			set songTitle to name of playingTrack
		on error messageText number errorNumber
			if errorNumber is -1728 or errorNumber is -1700 then
				my streamTitleInto(output, playback)
				return
			end if
			error messageText number errorNumber
		end try
		set trackID to my stableTrackID(playingTrack)
		try
			set songArtist to artist of playingTrack
			if songArtist is not missing value then output's setObject:songArtist forKey:"artist"
		end try
		try
			set songAlbum to album of playingTrack
			if songAlbum is not missing value then output's setObject:songAlbum forKey:"album"
		end try
		try
			set songDuration to duration of playingTrack
			if songDuration is not missing value then output's setObject:songDuration forKey:"duration"
		end try
		try
			set elapsed to player position
			if elapsed is not missing value then output's setObject:elapsed forKey:"position"
		end try
		-- Reject a sample when the source changed during these separate Apple events.
		set latestTrack to get current track
		if (my stableTrackID(latestTrack) is not trackID) or (name of latestTrack is not songTitle) or (player state is not playback) then
			output's removeAllObjects()
			output's setObject:"changed" forKey:"status"
			return
		end if
		if songTitle is not missing value and songTitle is not "" then
			output's setObject:songTitle forKey:"title"
		else
			my streamTitleInto(output, playback)
		end if
		if trackID is not "" then output's setObject:trackID forKey:"id"
	end tell
end snapshotInto

on streamTitleInto(output, playback)
	tell application "/System/Applications/Music.app"
		try
			set stationTitle to current stream title
			if stationTitle is not missing value and player state is playback then output's setObject:stationTitle forKey:"title"
		end try
	end tell
end streamTitleInto

on stableTrackID(playingTrack)
	tell application "/System/Applications/Music.app"
		try
			set persistentValue to persistent ID of playingTrack
			if persistentValue is not missing value and persistentValue is not "" and persistentValue is not "0000000000000000" then return "persistent:" & persistentValue
		end try
		try
			set databaseValue to database ID of playingTrack
			if databaseValue is not missing value and databaseValue > 0 then return "database:" & (databaseValue as text)
		end try
	end tell
	return ""
end stableTrackID

on trackArtwork(expectedID)
	tell application "/System/Applications/Music.app"
		set playingTrack to get current track
		if my stableTrackID(playingTrack) is not expectedID then return "changed"
		try
			set imageBytes to raw data of artwork 1 of playingTrack
		on error messageText number errorNumber
			if errorNumber is -1728 or errorNumber is -1700 or errorNumber is -1708 then return missing value
			error messageText number errorNumber
		end try
		if my stableTrackID(get current track) is not expectedID then return "changed"
		return imageBytes
	end tell
end trackArtwork

on runCommand(operation, argv, output)
	tell application "/System/Applications/Music.app"
		if operation is "play" then
			play
		else if operation is "pause" then
			pause
		else if operation is "toggle" then
			playpause
		else if operation is "next" then
			next track
		else if operation is "previous" then
			previous track
		else if operation is "seek" then
			set playingTrack to get current track
			set expectedID to item 3 of argv
			considering case
				if (expectedID is not "" and my stableTrackID(playingTrack) is not expectedID) or (expectedID is "" and name of playingTrack is not item 4 of argv) then
					output's setObject:"changed" forKey:"status"
					return
				end if
			end considering
			set lengthSeconds to duration of playingTrack
			if lengthSeconds is missing value or lengthSeconds ≤ 0 then
				output's setObject:"unsupported" forKey:"status"
				return
			end if
			set seekTo to player position + ((item 2 of argv) as integer)
			if seekTo < 0 then set seekTo to 0
			if seekTo > lengthSeconds then set seekTo to lengthSeconds
			set player position to seekTo
		else
			output's setObject:"unsupported" forKey:"status"
		end if
	end tell
end runCommand

on encodeJSON(output)
	set jsonBytes to current application's NSJSONSerialization's dataWithJSONObject:output options:0 |error|:(missing value)
	if jsonBytes is missing value then error "Could not encode Music response"
	return (current application's NSString's alloc()'s initWithData:jsonBytes encoding:(current application's NSUTF8StringEncoding)) as text
end encodeJSON
