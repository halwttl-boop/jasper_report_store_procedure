package com.spring.dto;

import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class ChatMessage {
    private Long id;
    private String sender;
    private String content;
    private String type = "CHAT";
    private String timestamp;
}
