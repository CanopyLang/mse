// Canopy MSE FFI -- Media Source Extensions bindings
//
// Imported via:
//   foreign import javascript "external/mse.js" as MseFFI


// ============================================================================
// RESULT / OPTION / LIST CONSTRUCTORS
// ============================================================================

function _Mse_ok(a)   { return __canopy_debug ? { $: 'Ok',  a: a } : { $: 0, a: a }; }
function _Mse_err(a)  { return __canopy_debug ? { $: 'Err', a: a } : { $: 1, a: a }; }
function _Mse_just(a) { return __canopy_debug ? { $: 'Just', a: a } : { $: 0, a: a }; }
var _Mse_nothing = __canopy_debug ? { $: 'Nothing' } : { $: 1 };
var _Mse_nil = __canopy_debug ? { $: '[]' } : { $: 0 };
function _Mse_cons(a, b) { return __canopy_debug ? { $: '::', a: a, b: b } : { $: 1, a: a, b: b }; }


// ============================================================================
// ERROR CONSTRUCTORS
// ============================================================================

function _Mse_notSupported()    { return __canopy_debug ? { $: 'NotSupported' }    : { $: 7 }; }
function _Mse_invalidArgument() { return __canopy_debug ? { $: 'InvalidArgument' } : { $: 8 }; }
function _Mse_permissionDenied(){ return __canopy_debug ? { $: 'PermissionDenied' }: { $: 6 }; }


// ============================================================================
// REGISTRIES
// ============================================================================

var _Mse_sources = {};       // int id -> { ms: MediaSource, url: string }
var _Mse_sourceBuffers = {}; // int id -> SourceBuffer
var _Mse_handlers = {};      // "sourceopen:3", "updateend:5" -> { perform, msg, listener }
var _Mse_counter = 0;


// ============================================================================
// READY STATE
// ============================================================================

function _Mse_readyStateFromString(s) {
    if (__canopy_debug) {
        if (s === 'open')   return { $: 'Open' };
        if (s === 'ended')  return { $: 'Ended' };
        return { $: 'Closed' };
    } else {
        if (s === 'open')   return { $: 1 };
        if (s === 'ended')  return { $: 2 };
        return { $: 0 };
    }
}


// ============================================================================
// TIME RANGES HELPER
// ============================================================================

function _Mse_getTimeRanges(ranges) {
    var result = _Mse_nil;
    for (var i = ranges.length - 1; i >= 0; i--) {
        result = _Mse_cons({ start: ranges.start(i), end: ranges.end(i) }, result);
    }
    return result;
}


// ============================================================================
// LIFECYCLE
// ============================================================================

/**
 * Create a new MediaSource and return { id, url }.
 * Fails with NotSupported if MediaSource is unavailable.
 * @canopy-type () -> a
 * @name mseCreate
 */
function mseCreate(_v) {
    return _Scheduler_binding(function(callback) {
        if (typeof MediaSource === 'undefined') {
            callback(_Scheduler_fail(_Mse_notSupported()));
            return;
        }
        var ms = new MediaSource();
        var id = ++_Mse_counter;
        var url = URL.createObjectURL(ms);
        _Mse_sources[id] = { ms: ms, url: url };
        var msId = __canopy_debug ? { $: 'MediaSourceId', a: id } : { $: 0, a: id };
        callback(_Scheduler_succeed({ id: msId, url: url }));
    });
}


/**
 * Attach a MediaSource blob URL to a media element.
 * @canopy-type a -> Int -> String -> b
 * @name mseAttachCmd
 */
var mseAttachCmd = F3(function(taskPerform, msId, elemId) {
    return A2(taskPerform, _Basics_never, _Scheduler_binding(function(callback) {
        var entry = _Mse_sources[msId];
        var el = document.getElementById(elemId);
        if (entry && el) {
            el.src = entry.url;
            el.load();
        }
        callback(_Scheduler_succeed(_Utils_Tuple0));
    }));
});


/**
 * Detach a media element from its MediaSource by clearing src.
 * @canopy-type a -> String -> b
 * @name mseDetachCmd
 */
var mseDetachCmd = F2(function(taskPerform, elemId) {
    return A2(taskPerform, _Basics_never, _Scheduler_binding(function(callback) {
        var el = document.getElementById(elemId);
        if (el) { el.removeAttribute('src'); el.load(); }
        callback(_Scheduler_succeed(_Utils_Tuple0));
    }));
});


/**
 * Transition MediaSource to Ended state.
 * @canopy-type Int -> a
 * @name mseEnd
 */
function mseEnd(msId) {
    return _Scheduler_binding(function(callback) {
        var entry = _Mse_sources[msId];
        if (!entry) { callback(_Scheduler_fail(_Mse_invalidArgument())); return; }
        try {
            entry.ms.endOfStream();
            callback(_Scheduler_succeed(_Utils_Tuple0));
        } catch(e) {
            callback(_Scheduler_fail(_Mse_invalidArgument()));
        }
    });
}


/**
 * Get the ready state of a MediaSource.
 * @canopy-type Int -> a
 * @name mseGetReadyState
 */
function mseGetReadyState(msId) {
    return _Scheduler_binding(function(callback) {
        var entry = _Mse_sources[msId];
        var state = entry ? entry.ms.readyState : 'closed';
        callback(_Scheduler_succeed(_Mse_readyStateFromString(state)));
    });
}


/**
 * Get the duration of a MediaSource in seconds.
 * @canopy-type Int -> a
 * @name mseGetDuration
 */
function mseGetDuration(msId) {
    return _Scheduler_binding(function(callback) {
        var entry = _Mse_sources[msId];
        var dur = (entry && !isNaN(entry.ms.duration)) ? entry.ms.duration : 0;
        callback(_Scheduler_succeed(dur));
    });
}


/**
 * Set the duration of a MediaSource in seconds.
 * @canopy-type Int -> Float -> a
 * @name mseSetDuration
 */
var mseSetDuration = F2(function(msId, duration) {
    return _Scheduler_binding(function(callback) {
        var entry = _Mse_sources[msId];
        if (!entry) { callback(_Scheduler_fail(_Mse_invalidArgument())); return; }
        try {
            entry.ms.duration = duration;
            callback(_Scheduler_succeed(_Utils_Tuple0));
        } catch(e) {
            callback(_Scheduler_fail(_Mse_invalidArgument()));
        }
    });
});


// ============================================================================
// SOURCE BUFFER MANAGEMENT
// ============================================================================

/**
 * Add a SourceBuffer to a MediaSource.
 * @canopy-type Int -> String -> a
 * @name mseAddSourceBuffer
 */
var mseAddSourceBuffer = F2(function(msId, mimeType) {
    return _Scheduler_binding(function(callback) {
        var entry = _Mse_sources[msId];
        if (!entry) { callback(_Scheduler_fail(_Mse_invalidArgument())); return; }
        if (typeof MediaSource !== 'undefined' && typeof MediaSource.isTypeSupported === 'function'
                && !MediaSource.isTypeSupported(mimeType)) {
            callback(_Scheduler_fail(_Mse_notSupported())); return;
        }
        try {
            var sb = entry.ms.addSourceBuffer(mimeType);
            var id = ++_Mse_counter;
            _Mse_sourceBuffers[id] = sb;
            var sbId = __canopy_debug ? { $: 'SourceBufferId', a: id } : { $: 0, a: id };
            callback(_Scheduler_succeed(sbId));
        } catch(e) {
            callback(_Scheduler_fail(_Mse_invalidArgument()));
        }
    });
});


/**
 * Remove a SourceBuffer from a MediaSource.
 * @canopy-type Int -> Int -> a
 * @name mseRemoveSourceBuffer
 */
var mseRemoveSourceBuffer = F2(function(msId, sbId) {
    return _Scheduler_binding(function(callback) {
        var entry = _Mse_sources[msId];
        var sb = _Mse_sourceBuffers[sbId];
        if (!entry || !sb) { callback(_Scheduler_fail(_Mse_invalidArgument())); return; }
        try {
            entry.ms.removeSourceBuffer(sb);
            delete _Mse_sourceBuffers[sbId];
            callback(_Scheduler_succeed(_Utils_Tuple0));
        } catch(e) {
            callback(_Scheduler_fail(_Mse_invalidArgument()));
        }
    });
});


// ============================================================================
// SOURCE BUFFER OPERATIONS
// ============================================================================

/**
 * Append bytes to a SourceBuffer. Fails if updating.
 * @canopy-type Int -> a -> b
 * @name mseAppendBuffer
 */
var mseAppendBuffer = F2(function(sbId, bytes) {
    return _Scheduler_binding(function(callback) {
        var sb = _Mse_sourceBuffers[sbId];
        if (!sb) { callback(_Scheduler_fail(_Mse_invalidArgument())); return; }
        if (sb.updating) { callback(_Scheduler_fail(_Mse_invalidArgument())); return; }
        try {
            // bytes is a Canopy Bytes value — extract the underlying ArrayBuffer
            var buf = bytes.buffer || bytes;
            sb.appendBuffer(buf);
            callback(_Scheduler_succeed(_Utils_Tuple0));
        } catch(e) {
            callback(_Scheduler_fail(_Mse_invalidArgument()));
        }
    });
});


/**
 * Remove buffered range from a SourceBuffer. Fails if updating.
 * @canopy-type Int -> Float -> Float -> a
 * @name mseRemoveRange
 */
var mseRemoveRange = F3(function(sbId, start, end_) {
    return _Scheduler_binding(function(callback) {
        var sb = _Mse_sourceBuffers[sbId];
        if (!sb) { callback(_Scheduler_fail(_Mse_invalidArgument())); return; }
        if (sb.updating) { callback(_Scheduler_fail(_Mse_invalidArgument())); return; }
        try {
            sb.remove(start, end_);
            callback(_Scheduler_succeed(_Utils_Tuple0));
        } catch(e) {
            callback(_Scheduler_fail(_Mse_invalidArgument()));
        }
    });
});


/**
 * Abort the current SourceBuffer operation.
 * @canopy-type Int -> a
 * @name mseAbort
 */
function mseAbort(sbId) {
    return _Scheduler_binding(function(callback) {
        var sb = _Mse_sourceBuffers[sbId];
        if (!sb) { callback(_Scheduler_fail(_Mse_invalidArgument())); return; }
        try {
            sb.abort();
            callback(_Scheduler_succeed(_Utils_Tuple0));
        } catch(e) {
            callback(_Scheduler_fail(_Mse_invalidArgument()));
        }
    });
}


// ============================================================================
// SOURCE BUFFER QUERIES
// ============================================================================

/**
 * Check whether a SourceBuffer is currently updating.
 * @canopy-type Int -> a
 * @name mseIsUpdating
 */
function mseIsUpdating(sbId) {
    return _Scheduler_binding(function(callback) {
        var sb = _Mse_sourceBuffers[sbId];
        callback(_Scheduler_succeed(!!(sb && sb.updating)));
    });
}


/**
 * Get the buffered time ranges for a SourceBuffer.
 * @canopy-type Int -> a
 * @name mseGetBuffered
 */
function mseGetBuffered(sbId) {
    return _Scheduler_binding(function(callback) {
        var sb = _Mse_sourceBuffers[sbId];
        if (!sb || !sb.buffered) {
            callback(_Scheduler_succeed(_Mse_nil));
            return;
        }
        callback(_Scheduler_succeed(_Mse_getTimeRanges(sb.buffered)));
    });
}


/**
 * Set the timestamp offset for a SourceBuffer.
 * @canopy-type Int -> Float -> a
 * @name mseSetTimestampOffset
 */
var mseSetTimestampOffset = F2(function(sbId, offset) {
    return _Scheduler_binding(function(callback) {
        var sb = _Mse_sourceBuffers[sbId];
        if (!sb) { callback(_Scheduler_fail(_Mse_invalidArgument())); return; }
        try {
            sb.timestampOffset = offset;
            callback(_Scheduler_succeed(_Utils_Tuple0));
        } catch(e) {
            callback(_Scheduler_fail(_Mse_invalidArgument()));
        }
    });
});


/**
 * Set the append window start and end for a SourceBuffer.
 * @canopy-type Int -> Float -> Float -> a
 * @name mseSetAppendWindow
 */
var mseSetAppendWindow = F3(function(sbId, start, end_) {
    return _Scheduler_binding(function(callback) {
        var sb = _Mse_sourceBuffers[sbId];
        if (!sb) { callback(_Scheduler_fail(_Mse_invalidArgument())); return; }
        if (start >= end_) { callback(_Scheduler_fail(_Mse_invalidArgument())); return; }
        try {
            sb.appendWindowStart = start;
            sb.appendWindowEnd = end_;
            callback(_Scheduler_succeed(_Utils_Tuple0));
        } catch(e) {
            callback(_Scheduler_fail(_Mse_invalidArgument()));
        }
    });
});


// ============================================================================
// EVENT HANDLERS
// ============================================================================

function _Mse_setHandler(key, target, event, taskPerform, msg) {
    var existing = _Mse_handlers[key];
    if (existing) { target.removeEventListener(event, existing.listener); }
    var listener = function() {
        var entry = _Mse_handlers[key];
        if (entry) { A2(entry.perform, _Basics_identity, _Scheduler_succeed(entry.msg)); }
    };
    _Mse_handlers[key] = { perform: taskPerform, msg: msg, listener: listener };
    target.addEventListener(event, listener);
}

function _Mse_clearHandler(key, target, event) {
    var existing = _Mse_handlers[key];
    if (existing) {
        target.removeEventListener(event, existing.listener);
        delete _Mse_handlers[key];
    }
}


/**
 * Register sourceopen handler on a MediaSource.
 * @canopy-type a -> Int -> b -> c
 * @name mseOnSourceOpenCmd
 */
var mseOnSourceOpenCmd = F3(function(taskPerform, msId, msg) {
    return A2(taskPerform, _Basics_never, _Scheduler_binding(function(callback) {
        var entry = _Mse_sources[msId];
        if (entry) { _Mse_setHandler('sourceopen:' + msId, entry.ms, 'sourceopen', taskPerform, msg); }
        callback(_Scheduler_succeed(_Utils_Tuple0));
    }));
});


/**
 * Register sourceended handler on a MediaSource.
 * @canopy-type a -> Int -> b -> c
 * @name mseOnSourceEndedCmd
 */
var mseOnSourceEndedCmd = F3(function(taskPerform, msId, msg) {
    return A2(taskPerform, _Basics_never, _Scheduler_binding(function(callback) {
        var entry = _Mse_sources[msId];
        if (entry) { _Mse_setHandler('sourceended:' + msId, entry.ms, 'sourceended', taskPerform, msg); }
        callback(_Scheduler_succeed(_Utils_Tuple0));
    }));
});


/**
 * Register updateend handler on a SourceBuffer.
 * @canopy-type a -> Int -> b -> c
 * @name mseOnUpdateEndCmd
 */
var mseOnUpdateEndCmd = F3(function(taskPerform, sbId, msg) {
    return A2(taskPerform, _Basics_never, _Scheduler_binding(function(callback) {
        var sb = _Mse_sourceBuffers[sbId];
        if (sb) { _Mse_setHandler('updateend:' + sbId, sb, 'updateend', taskPerform, msg); }
        callback(_Scheduler_succeed(_Utils_Tuple0));
    }));
});


/**
 * Register error handler on a SourceBuffer.
 * @canopy-type a -> Int -> b -> c
 * @name mseOnUpdateErrorCmd
 */
var mseOnUpdateErrorCmd = F3(function(taskPerform, sbId, msg) {
    return A2(taskPerform, _Basics_never, _Scheduler_binding(function(callback) {
        var sb = _Mse_sourceBuffers[sbId];
        if (sb) { _Mse_setHandler('error:' + sbId, sb, 'error', taskPerform, msg); }
        callback(_Scheduler_succeed(_Utils_Tuple0));
    }));
});


/**
 * Clear sourceopen handler for a MediaSource.
 * @canopy-type a -> Int -> b
 * @name mseClearSourceOpenCmd
 */
var mseClearSourceOpenCmd = F2(function(taskPerform, msId) {
    return A2(taskPerform, _Basics_never, _Scheduler_binding(function(callback) {
        var entry = _Mse_sources[msId];
        if (entry) { _Mse_clearHandler('sourceopen:' + msId, entry.ms, 'sourceopen'); }
        callback(_Scheduler_succeed(_Utils_Tuple0));
    }));
});


/**
 * Clear sourceended handler for a MediaSource.
 * @canopy-type a -> Int -> b
 * @name mseClearSourceEndedCmd
 */
var mseClearSourceEndedCmd = F2(function(taskPerform, msId) {
    return A2(taskPerform, _Basics_never, _Scheduler_binding(function(callback) {
        var entry = _Mse_sources[msId];
        if (entry) { _Mse_clearHandler('sourceended:' + msId, entry.ms, 'sourceended'); }
        callback(_Scheduler_succeed(_Utils_Tuple0));
    }));
});


/**
 * Clear updateend handler for a SourceBuffer.
 * @canopy-type a -> Int -> b
 * @name mseClearUpdateEndCmd
 */
var mseClearUpdateEndCmd = F2(function(taskPerform, sbId) {
    return A2(taskPerform, _Basics_never, _Scheduler_binding(function(callback) {
        var sb = _Mse_sourceBuffers[sbId];
        if (sb) { _Mse_clearHandler('updateend:' + sbId, sb, 'updateend'); }
        callback(_Scheduler_succeed(_Utils_Tuple0));
    }));
});


/**
 * Clear error handler for a SourceBuffer.
 * @canopy-type a -> Int -> b
 * @name mseClearUpdateErrorCmd
 */
var mseClearUpdateErrorCmd = F2(function(taskPerform, sbId) {
    return A2(taskPerform, _Basics_never, _Scheduler_binding(function(callback) {
        var sb = _Mse_sourceBuffers[sbId];
        if (sb) { _Mse_clearHandler('error:' + sbId, sb, 'error'); }
        callback(_Scheduler_succeed(_Utils_Tuple0));
    }));
});
