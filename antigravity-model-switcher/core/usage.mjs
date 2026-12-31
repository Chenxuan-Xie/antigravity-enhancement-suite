const number=value=>Number.isFinite(value)&&value>=0?value:null;
export function normalizeUsage(raw){
  if(!raw)return null;
  let input=number(raw.inputTokens??raw.prompt_tokens??raw.input_tokens),output=number(raw.outputTokens??raw.completion_tokens??raw.output_tokens);
  const cacheRead=number(raw.cacheReadTokens??raw.input_tokens_details?.cached_tokens??raw.prompt_tokens_details?.cached_tokens??raw.cache_read_input_tokens);
  const cacheCreation=number(raw.cacheCreationTokens??raw.cacheWriteTokens??raw.cache_creation_input_tokens);
  const thinking=number(raw.thinkingTokens??raw.output_tokens_details?.reasoning_tokens??raw.completion_tokens_details?.reasoning_tokens);
  // Anthropic input_tokens 不包含缓存命中/写入部分，需累加；
  // OpenAI Responses API（含 input_tokens_details / output_tokens_details）已将 cached/reasoning 计入总量，切勿重复相加。
  const isResponsesStyle=raw.input_tokens_details!==undefined||raw.output_tokens_details!==undefined;
  if(raw.input_tokens!==undefined&&!isResponsesStyle&&input!==null)input+=(cacheCreation||0)+(cacheRead||0);
  if(input===null&&output===null)return null;
  const out={inputTokens:input,outputTokens:output};
  if(cacheRead!==null)out.cacheReadTokens=cacheRead;
  if(cacheCreation!==null){out.cacheCreationTokens=cacheCreation;out.cacheWriteTokens=cacheCreation;}
  out.cacheDataAvailable=cacheRead!==null||cacheCreation!==null;
  if(thinking!==null)out.thinkingTokens=thinking;
  return out;
}
export function createUsageAccumulator(){
  let input=0,output=0,cacheRead=0,cacheWrite=0,thinking=0,rounds=0,reported=0,inputReported=0,outputReported=0,cacheReported=0,cacheWriteReported=0,thinkingReported=0;
  return {add(raw){rounds++;const value=normalizeUsage(raw);if(value){reported++;if(value.inputTokens!==null){input+=value.inputTokens;inputReported++;}if(value.outputTokens!==null){output+=value.outputTokens;outputReported++;}if(value.cacheReadTokens!==undefined){cacheRead+=value.cacheReadTokens;cacheReported++;}if(value.cacheWriteTokens!==undefined){cacheWrite+=value.cacheWriteTokens;cacheWriteReported++;}if(value.thinkingTokens!==undefined){thinking+=value.thinkingTokens;thinkingReported++;}}return this.value();},
    value(){const result={inputTokens:inputReported?input:null,outputTokens:outputReported?output:null,reportedRounds:reported,totalRounds:rounds,complete:rounds>0&&inputReported===rounds&&outputReported===rounds};if(cacheReported)result.cacheReadTokens=cacheRead;if(cacheWriteReported)result.cacheWriteTokens=cacheWrite;if(cacheReported||cacheWriteReported)result.cacheDataAvailable=true;if(thinkingReported)result.thinkingTokens=thinking;return result;}};
}
