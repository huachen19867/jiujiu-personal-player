package cn.jiujiu.personalplayer;

import java.io.IOException;

public final class ApeDecodeException extends IOException {
    public ApeDecodeException(String message) {
        super(message);
    }

    public ApeDecodeException(String message, Throwable cause) {
        super(message, cause);
    }
}
