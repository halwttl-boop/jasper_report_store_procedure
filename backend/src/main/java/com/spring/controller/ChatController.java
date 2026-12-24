package com.spring.controller;

import com.spring.dto.ChatMessage;
import com.spring.service.ChatService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.SendTo;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ResponseBody;

import java.util.List;
import java.util.Map;

@Slf4j
@Controller
@RequiredArgsConstructor
public class ChatController {

    private final ChatService chatService;

    @MessageMapping("/send")
    @SendTo("/topic/messages")
    public ChatMessage sendMessage(ChatMessage message) {
        return chatService.processMessage(message);
    }

    @MessageMapping("/delete")
    @SendTo("/topic/delete")
    public Map<String, Object> deleteMessage(Map<String, Object> payload) {
        Long id = Long.valueOf(payload.get("id").toString());
        String sender = payload.get("sender").toString();
        chatService.deleteMessage(id, sender);
        return payload;
    }

    @CrossOrigin(origins = "*")
    @GetMapping("/api/history")
    @ResponseBody
    public List<Map<String, Object>> getMessageHistory() {
        return chatService.getMessageHistory();
    }

    @MessageMapping("/poll/create")
    @SendTo("/topic/poll")
    public List<Map<String, Object>> createPoll(Map<String, String> payload) {
        return chatService.createPoll(payload);
    }

    @MessageMapping("/poll/vote")
    @SendTo("/topic/poll")
    public List<Map<String, Object>> votePoll(Map<String, Object> payload) {
        Long optionId = Long.valueOf(payload.get("optionId").toString());
        String voter = payload.getOrDefault("voter", "").toString();
        return chatService.votePoll(optionId, voter);
    }

    @MessageMapping("/poll/delete")
    @SendTo("/topic/poll")
    public List<Map<String, Object>> deletePoll(Map<String, Object> payload) {
        Long pollId = Long.valueOf(payload.get("pollId").toString());
        String sender = payload.get("sender").toString();
        return chatService.deletePoll(pollId, sender);
    }

    @MessageMapping("/react")
    @SendTo("/topic/reactions")
    public Map<String, String> sendReaction(Map<String, String> payload) {
        return payload;
    }

    @MessageMapping("/typing")
    @SendTo("/topic/typing")
    public Map<String, Object> sendTyping(Map<String, Object> payload) {
        String sender = (String) payload.get("sender");
        if (sender == null || sender.trim().isEmpty()) {
            payload.put("isTyping", false);
        }
        return payload;
    }

    @MessageMapping("/theme")
    @SendTo("/topic/theme")
    public Map<String, String> changeTheme(Map<String, String> payload) {
        log.info("Theme switched to {} by {}", payload.get("theme"), payload.get("sender"));
        return payload;
    }

    @MessageMapping("/sync")
    @SendTo("/topic/users")
    public int syncUsers() {
        return chatService.getActiveUserCount();
    }
    
    @CrossOrigin(origins = "*")
    @GetMapping("/api/report/pdf")
    public org.springframework.http.ResponseEntity<byte[]> downloadChatReport() {
        try {
            byte[] pdfBytes = chatService.generateChatPdfReport();
            return org.springframework.http.ResponseEntity.ok()
                    .header(org.springframework.http.HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=chat_session_report.pdf")
                    .contentType(org.springframework.http.MediaType.APPLICATION_PDF)
                    .body(pdfBytes);
        } catch (Exception e) {
            log.error("Failed to generate JasperReport PDF", e);
            return org.springframework.http.ResponseEntity.internalServerError().build();
        }
    }

    
}
