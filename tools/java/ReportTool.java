/**
 * Agent Lab 研报数据工具节点 — Java 25, zero dependencies.
 * Uses the JDK built-in com.sun.net.httpserver.HttpServer.
 *
 * Compile: javac ReportTool.java
 * Run:     java ReportTool [port]        (default 8790)
 *
 * GET /health
 * GET /api/report?topic=<keyword>  -> structured mock research facts
 */
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.Map;

public class ReportTool {

    public static void main(String[] args) throws Exception {
        int port = args.length > 0 ? Integer.parseInt(args[0]) : 8790;
        HttpServer server = HttpServer.create(new InetSocketAddress(port), 0);
        server.createContext("/health", exchange -> respond(exchange, 200,
                "{\"status\":\"ok\",\"service\":\"report-tool\"}"));
        server.createContext("/api/report", exchange -> {
            Map<String, String> params = query(exchange.getRequestURI().getRawQuery());
            String topic = params.getOrDefault("topic", "").trim();
            if (topic.isEmpty()) {
                respond(exchange, 400, "{\"error\":\"topic is required\"}");
                return;
            }
            respond(exchange, 200, report(topic));
        });
        server.setExecutor(null);
        server.start();
        System.out.println("[report-tool] http://localhost:" + port + " (java " + System.getProperty("java.version") + ")");
    }

    /** Structured mock facts — swap for a real data source later. */
    private static String report(String topic) {
        String safe = topic.replace("\\", "\\\\").replace("\"", "\\\"");
        String date = LocalDate.now().toString();
        return "{"
                + "\"topic\":\"" + safe + "\","
                + "\"asOf\":\"" + date + "\","
                + "\"facts\":["
                + "{\"metric\":\"营收同比\",\"value\":\"+18%\",\"source\":\"模拟数据源\"},"
                + "{\"metric\":\"毛利率\",\"value\":\"42%\",\"source\":\"模拟数据源\"},"
                + "{\"metric\":\"经营现金流同比\",\"value\":\"-5%\",\"source\":\"模拟数据源\"}"
                + "],"
                + "\"note\":\"以上为工具节点返回的模拟事实，接入真实数据源后需替换\""
                + "}";
    }

    private static Map<String, String> query(String raw) {
        Map<String, String> out = new LinkedHashMap<>();
        if (raw == null || raw.isEmpty()) return out;
        for (String pair : raw.split("&")) {
            String[] kv = pair.split("=", 2);
            String key = URLDecoder.decode(kv[0], StandardCharsets.UTF_8);
            String value = kv.length > 1 ? URLDecoder.decode(kv[1], StandardCharsets.UTF_8) : "";
            out.put(key, value);
        }
        return out;
    }

    private static void respond(HttpExchange exchange, int status, String body) throws IOException {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().add("Content-Type", "application/json; charset=utf-8");
        exchange.getResponseHeaders().add("Access-Control-Allow-Origin", "*");
        exchange.sendResponseHeaders(status, bytes.length);
        try (OutputStream os = exchange.getResponseBody()) {
            os.write(bytes);
        }
    }
}
