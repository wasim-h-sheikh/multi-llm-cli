#!/usr/bin/env node

require("dotenv").config();
require("dotenv").config({ path: "./.env" });
  
const axios = require("axios");
const { Command } = require("commander");

const program = new Command();

program
  .name("llm")
  .description("LLM Gateway CLI")
  .version("1.0.0");

function authHeaders() {
  return {
    Authorization: process.env.API_KEY
      ? `Bearer ${process.env.API_KEY}`
      : "",
    "Content-Type": "application/json"
  };
}

//
// 🔥 CHAT COMMAND
//

program
  .command("chat")
  .requiredOption("--model <model>", "Model name")
  .requiredOption("--prompt <prompt>", "Prompt text")
  .action(async (options) => {

    try {

      const response = await axios.post(
        `${process.env.API_URL}/v1/chat/completions`,
        {
          model: options.model,
          messages: [
            {
              role: "user",
              content: options.prompt
            }
          ]
        },
        {
          headers: authHeaders()
        }
      );

      const content =
        response.data.choices[0].message.content;

      console.log("\n🧠 Response:\n");
      console.log(content);

    } catch (error) {

      console.error("\n❌ Error:");

      console.error(
        error.response?.data || error.message
      );
    }
  });
  
//
// 🔥 MULTI MODEL COMPARE
//

program
  .command("compare")
  .requiredOption(
    "--models <models>",
    "Comma separated models"
  )
  .requiredOption(
    "--prompt <prompt>",
    "Prompt text"
  )
  .action(async (options) => {

    try {

      const models =
        options.models
          .split(",")
          .map(m => m.trim());

      const response = await axios.post(
        `${process.env.API_URL}/v1/chat/compare`,
        {
          models,
          messages: [
            {
              role: "user",
              content: options.prompt
            }
          ]
        },
        {
          headers: authHeaders()
        }
      );

      console.log(
        "\n🧠 Multi-Model Comparison:\n"
      );

      response.data.responses.forEach(
        (result, index) => {

          console.log(
            `\n============================`
          );

          console.log(
            `Model #${index + 1}`
          );

          console.log(
            `============================`
          );

          console.log(
            `Model: ${result.model}`
          );

          console.log(
            `Provider: ${result.provider}`
          );

          console.log(
            `Latency: ${result.latencyMs} ms`
          );

          console.log(
            `Success: ${result.success}`
          );

          if (result.success) {

            console.log("\nResponse:\n");

            console.log(result.content);

          } else {

            console.log("\nError:\n");

            console.log(result.error);
          }
        }
      );

    } catch (error) {

      console.error("\n❌ Error:");

      console.error(
        error.response?.data || error.message
      );
    }
  });  
  
//
// 🔥 INTELLIGENT ROUTING CHAT
//

program
  .command("route")
  .requiredOption(
    "--strategy <strategy>",
    "Routing strategy"
  )
  .requiredOption(
    "--prompt <prompt>",
    "Prompt text"
  )
  .option(
    "--requestType <requestType>",
    "Request type"
  )
  .action(async (options) => {

    try {

      const payload = {
        routing: {
          strategy: options.strategy
        },
        messages: [
          {
            role: "user",
            content: options.prompt
          }
        ]
      };

      if (options.requestType) {
        payload.routing.requestType =
          options.requestType;
      }

      const response = await axios.post(
        `${process.env.API_URL}/v1/chat/route`,
        payload,
        {
          headers: authHeaders()
        }
      );

      const data = response.data;

      console.log("\n🧠 Intelligent Routing\n");

      console.log(
        `Selected Model: ${data.selectedModel}`
      );

      console.log(
        `Provider: ${data.provider}`
      );

      console.log(
        `Reason: ${data.reason}`
      );

      console.log("\nResponse:\n");

      console.log(data.response);

    } catch (error) {

      console.error("\n❌ Error:");

      console.error(
        error.response?.data || error.message
      );
    }
  });
  
  
//
// 🔥 STREAMING CHAT
//

program
  .command("stream")
  .requiredOption("--provider <provider>", "Provider")
  .requiredOption("--model <model>", "Model name")
  .requiredOption("--prompt <prompt>", "Prompt text")
  .action(async (options) => {

    console.log("\n🔥 Streaming Started\n");

    try {

      const response = await fetch(
        `${process.env.API_URL}/v1/chat/stream`,
        {
          method: "POST",

          headers: {
            ...authHeaders(),
            Accept: "text/event-stream"
          },

          body: JSON.stringify({
            provider: options.provider,
            model: options.model,
            prompt: options.prompt
          })
        }
      );

      if (!response.ok) {

        throw new Error(
          `HTTP ${response.status}`
        );
      }

      console.log(
        "✅ Connected to streaming endpoint\n"
      );

      const reader =
        response.body.getReader();

      const decoder =
        new TextDecoder();

      let buffer = "";

      while (true) {

        const { done, value } =
          await reader.read();

        if (done) {

          console.log(
            "\n\n✅ Stream completed\n"
          );

          break;
        }

        // append streamed chunk
        buffer += decoder.decode(
          value,
          { stream: true }
        );

        /*
         * SSE events end with:
         *
         * \n\n
         */

        const events =
          buffer.split("\n\n");

        // keep incomplete event in buffer
        buffer = events.pop() || "";

        for (const event of events) {
        //  console.log("RAW EVENT:", event);
          const lines =
            event.split("\n");

          for (const line of lines) {

            if (
              !line.startsWith("data:")
            ) {
              continue;
            }

            const json =
              line.replace("data:", "")
                  .trim();

            if (!json) {
              continue;
            }

            try {

              const parsed =
                JSON.parse(json);

              // error chunk
              if (parsed.error) {

                console.log(
                  `\n❌ ERROR: ${parsed.errorMessage}`
                );

                continue;
              }

              // completion chunk
              if (parsed.completed) {
                continue;
              }

              // print streamed token
              process.stdout.write(
                parsed.content || ""
              );

            } catch (err) {

              console.error(
                "\n❌ Failed parsing SSE chunk:"
              );

              console.error(json);
            }
          }
        }
      }

    } catch (error) {

      console.error(
        "\n❌ Streaming Error:"
      );

      console.error(error.message);
    }
  });

//
// 🔥 PARALLEL STREAMING (MULTI MODEL)
//

program
  .command("multi-stream")
  .description(
    "Stream the same prompt to multiple models in parallel"
  )
  .requiredOption(
    "--models <model>",
    "Comma separated provider:models pairs, " +
      "e.g. openai:gpt-4,anthropic:claude-3-5-sonnet,google:gemini-2.5-flash"
  )
  .requiredOption("--prompt <prompt>", "Prompt text")
  .action(async (options) => {

    // Parse "provider:model,provider:model" into target objects.
    const targets =
      options.models
        .split(",")
        .map(pair => pair.trim())
        .filter(Boolean)
        .map(pair => {

          const idx = pair.indexOf(":");

          if (idx === -1) {
            throw new Error(
              `Invalid model "${pair}". ` +
                `Expected format provider:model`
            );
          }

          return {
            provider: pair.slice(0, idx).trim(),
            model: pair.slice(idx + 1).trim()
          };
        });

    console.log("\n🔥 Parallel Streaming Started\n");

    targets.forEach(t =>
      console.log(`  • ${t.provider}:${t.model}`)
    );

    // Per-model accumulated output + state, keyed by provider:model.
    const state = {};

    const keyOf = (provider, model) =>
      `${provider}:${model}`;

    const ensure = (provider, model) => {

      const key = keyOf(provider, model);

      if (!state[key]) {
        state[key] = {
          provider,
          model,
          content: "",
          done: false,
          error: null
        };
      }

      return state[key];
    };

    // Track which model the cursor is currently printing,
    // so we only print a header when the active model switches.
    let activeKey = null;

    const writeToken = (entry, token) => {

      const key = keyOf(entry.provider, entry.model);

      if (key !== activeKey) {

        process.stdout.write(
          `\n\n──────── ${entry.provider}:${entry.model} ────────\n`
        );

        activeKey = key;
      }

      process.stdout.write(token);
    };

    try {

      const response = await fetch(
        `${process.env.API_URL}/v1/chat/stream/parallel`,
        {
          method: "POST",

          headers: {
            ...authHeaders(),
            Accept: "text/event-stream"
          },

          body: JSON.stringify({
            prompt: options.prompt,
            targets
          })
        }
      );

      if (!response.ok) {

        throw new Error(
          `HTTP ${response.status}`
        );
      }

      console.log(
        "\n✅ Connected to parallel streaming endpoint\n"
      );

      const reader =
        response.body.getReader();

      const decoder =
        new TextDecoder();

      let buffer = "";

      while (true) {

        const { done, value } =
          await reader.read();

        if (done) {
          break;
        }

        buffer += decoder.decode(
          value,
          { stream: true }
        );

        // SSE events are separated by a blank line.
        const events =
          buffer.split("\n\n");

        // Keep the trailing (possibly incomplete) event buffered.
        buffer = events.pop() || "";

        for (const event of events) {

          const lines =
            event.split("\n");

          for (const line of lines) {

            if (!line.startsWith("data:")) {
              continue;
            }

            const json =
              line.replace("data:", "")
                  .trim();

            if (!json) {
              continue;
            }

            try {

              const parsed =
                JSON.parse(json);

              const entry = ensure(
                parsed.provider,
                parsed.model
              );

              // Per-model error chunk (one model failed,
              // others keep streaming).
              if (parsed.error) {

                entry.error =
                  parsed.errorMessage;

                entry.done = true;

                process.stdout.write(
                  `\n\n❌ ${entry.provider}:${entry.model} ` +
                    `ERROR: ${parsed.errorMessage}\n`
                );

                activeKey = null;

                continue;
              }

              // Per-model completion chunk.
              if (parsed.completed) {
                entry.done = true;
                continue;
              }

              const token = parsed.content || "";

              if (token) {
                entry.content += token;
                writeToken(entry, token);
              }

            } catch (err) {

              console.error(
                "\n❌ Failed parsing SSE chunk:"
              );

              console.error(json);
            }
          }
        }
      }

      // Final per-model summary.
      console.log("\n\n========================================");
      console.log("✅ Parallel stream completed");
      console.log("========================================\n");

      targets.forEach(t => {

        const entry =
          state[keyOf(t.provider, t.model)];

        const chars =
          entry ? entry.content.length : 0;

        const status = !entry
          ? "no output"
          : entry.error
            ? `error: ${entry.error}`
            : entry.done
              ? "completed"
              : "incomplete";

        console.log(
          `  • ${t.provider}:${t.model} — ` +
            `${chars} chars (${status})`
        );
      });

      console.log("");

    } catch (error) {

      console.error(
        "\n❌ Parallel Streaming Error:"
      );

      console.error(error.message);
    }
  });

//
// 🔥 CREATE MODEL
//

program
  .command("models:create")
  .requiredOption("--name <name>", "Model name")
  .requiredOption("--provider <provider>", "Provider")
  .requiredOption("--providerBeanName <providerBeanName>", "Provider bean name")
  .requiredOption("--inputCost <inputCost>", "Input cost per 1k")
  .requiredOption("--outputCost <outputCost>", "Output cost per 1k")
  .requiredOption("--latency <latency>", "Average latency")
  .requiredOption("--contextWindow <contextWindow>", "Context window")
  .option("--streaming <streaming>", "Supports streaming", "true")
  .option("--tools <tools>", "Supports tools", "false")
  .option("--enabled <enabled>", "Enabled", "true")
  .action(async (options) => {

    try {

      const payload = {
        modelName: options.name,
        provider: options.provider,
        providerBeanName: options.providerBeanName,
        inputCostPer1k: parseFloat(options.inputCost),
        outputCostPer1k: parseFloat(options.outputCost),
        avgLatencyMs: parseInt(options.latency),
        contextWindow: parseInt(options.contextWindow),
        supportsStreaming:
          options.streaming === "true",
        supportsTools:
          options.tools === "true",
        enabled:
          options.enabled === "true"
      };

      const response = await axios.post(
        `${process.env.API_URL}/admin/models`,
        payload,
        {
          headers: authHeaders()
        }
      );

      console.log("\n Model created:\n");

      console.log(response.data);

    } catch (error) {

      console.error("\n Error:");

      console.error(
        error.response?.data || error.message
      );
    }
  });

//
// 🔥 LIST MODELS
//

program
  .command("models:list")
  .action(async () => {

    try {

      const response = await axios.get(
        `${process.env.API_URL}/admin/models`,
        {
          headers: authHeaders()
        }
      );

      console.log("\n📦 Models:\n");

      console.table(response.data);

    } catch (error) {

      console.error("\n Error:");

      console.error(
        error.response?.data || error.message
      );
    }
  });

//
// 🔥 DISABLE MODEL
//

program
  .command("models:disable")
  .requiredOption("--id <id>", "Model ID")
  .action(async (options) => {

    try {

      const response = await axios.patch(
        `${process.env.API_URL}/admin/models/${options.id}/disable`,
        {},
        {
          headers: authHeaders()
        }
      );

      console.log("\n Success:\n");

      console.log(response.data);

    } catch (error) {

      console.error("\n Error:");

      console.error(
        error.response?.data || error.message
      );
    }
  });

program.parse();